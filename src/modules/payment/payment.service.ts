import type { Payment, Prisma } from '@prisma/client';
import StatusCodes from 'http-status-codes';
import type Stripe from 'stripe';
import envVariables from '../../config/env';
import { logger } from '../../config/logger';
import { prisma } from '../../config/prisma';
import { callStripe, stripe } from '../../config/stripe';
import { AppError } from '../../errors/AppError';
import { toPageMeta, toPageRange } from '../../utils/query';
import { toDateText } from '../course/course.service';
import { sendEnrollmentEmails } from '../enrollment/enrollment.email';
import type { PaymentQuery } from './payment.validation';

type Session = Stripe.Checkout.Session;

const paymentChanged = () =>
  new AppError(
    StatusCodes.CONFLICT,
    'This payment changed in the meantime. Try again.'
  );

/**
 * Marks the payment and its enrollment as paid, if Stripe says the session is paid.
 * Then emails the student and the instructor.
 * The webhook and the success page can both call this, so a second call changes nothing.
 * The session must come from Stripe, never from the browser.
 */
const markPaid = async (session: Session) => {
  const paymentId = session.client_reference_id;
  if (session.payment_status !== 'paid' || !paymentId) return;

  const transactionId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : (session.payment_intent?.id ?? session.id);

  const paidEnrollmentId = await prisma.$transaction(async (tx) => {
    const [payment] = await tx.payment.updateManyAndReturn({
      where: { id: paymentId, status: 'PENDING' },
      data: { status: 'PAID', transactionId, checkoutSessionId: session.id },
    });
    if (payment) {
      await tx.enrollment.update({
        where: { id: payment.enrollmentId },
        data: { status: 'PAID' },
      });
      return payment.enrollmentId;
    }

    const existing = await tx.payment.findUnique({ where: { id: paymentId } });
    if (existing?.transactionId !== transactionId) {
      logger.error(
        { paymentId, transactionId },
        'Stripe took money for a payment that is not pending. Refund it by hand.'
      );
    }
    return null;
  });

  // Awaited, because Vercel can stop the function as soon as it replies.
  if (paidEnrollmentId) await sendEnrollmentEmails(paidEnrollmentId);
};

/** Loads the payment's Checkout session, or null if there is none yet. */
const loadSession = async ({ checkoutSessionId }: Payment) =>
  checkoutSessionId
    ? callStripe((client) =>
        client.checkout.sessions.retrieve(checkoutSessionId)
      )
    : null;

/** Loads the session like above, but refuses when the student already paid in it. */
const loadUnpaidSession = async (payment: Payment) => {
  const session = await loadSession(payment);
  if (session?.payment_status === 'paid') {
    await markPaid(session);
    throw new AppError(
      StatusCodes.CONFLICT,
      'You already paid for this course.'
    );
  }
  return session;
};

const expireSession = (id: string) =>
  callStripe((client) => client.checkout.sessions.expire(id));

/**
 * Returns the URL of the Stripe page where the student pays.
 * Uses the same page again while it is open, so a student cannot pay twice.
 */
const getCheckoutUrl = async (
  payment: Payment,
  courseTitle: string,
  email: string
) => {
  const current = await loadUnpaidSession(payment);
  if (current?.status === 'open' && current.url) return current.url;

  const pageUrl = (page: 'success' | 'cancel') => {
    const url = new URL(`/payment/${page}`, envVariables.FRONTEND_URL);
    url.searchParams.set('enrollment', payment.enrollmentId);
    return url.toString();
  };

  const session = await callStripe((client) =>
    client.checkout.sessions.create(
      {
        mode: 'payment',
        // A card payment succeeds or fails at once. Some other methods take days.
        allowed_payment_method_types: ['card'],
        client_reference_id: payment.id,
        customer_email: email,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'usd',
              // Stripe counts in cents
              unit_amount: payment.amount * 100,
              product_data: { name: courseTitle },
            },
          },
        ],
        success_url: pageUrl('success'),
        cancel_url: pageUrl('cancel'),
      },
      // Two clicks at the same moment send the same key, so Stripe makes one session.
      { idempotencyKey: `checkout-${payment.id}-${current?.id ?? 'first'}` }
    )
  );

  const { count } = await prisma.payment.updateMany({
    where: {
      id: payment.id,
      status: 'PENDING',
      OR: [
        { checkoutSessionId: payment.checkoutSessionId },
        { checkoutSessionId: session.id },
      ],
    },
    data: { checkoutSessionId: session.id },
  });
  if (count === 0) {
    // The student cancelled in another tab, so nobody may pay in this session.
    await expireSession(session.id);
    throw paymentChanged();
  }

  return session.url as string;
};

/** Asks Stripe whether the student paid, and saves the answer. */
const confirm = async (payment: Payment) => {
  if (payment.status !== 'PENDING') return;
  const session = await loadSession(payment);
  if (session) await markPaid(session);
};

/** Closes the Stripe page, so the student cannot pay after they cancel. */
const closeCheckout = async (payment: Payment) => {
  const session = await loadUnpaidSession(payment);
  if (session?.status === 'open') await expireSession(session.id);
};

/** Handles a message from Stripe, after checking that Stripe really sent it. */
const handleWebhook = async (body: Buffer, signature: string) => {
  const secret = envVariables.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    throw new AppError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Payments are not available right now.'
    );
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, secret);
  } catch {
    throw new AppError(StatusCodes.BAD_REQUEST, 'Invalid Stripe signature.');
  }

  if (event.type === 'checkout.session.completed') {
    await markPaid(event.data.object);
  }
};

/** One page of the payments that match, newest first. */
const getPage = async (
  where: Prisma.PaymentWhereInput,
  query: PaymentQuery
) => {
  const meta = toPageMeta(await prisma.payment.count({ where }), query);
  const payments = await prisma.payment.findMany({
    where,
    include: {
      enrollment: {
        select: {
          course: { select: { id: true, title: true } },
          student: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    ...toPageRange(meta),
  });
  return { payments, meta };
};

type PaymentWithDetails = Awaited<
  ReturnType<typeof getPage>
>['payments'][number];

const toPublicPayment = (payment: PaymentWithDetails) => ({
  id: payment.id,
  enrollmentId: payment.enrollmentId,
  transactionId: payment.transactionId,
  amount: payment.amount,
  status: payment.status.toLowerCase(),
  createdAt: toDateText(payment.createdAt),
  /** Null when the instructor deleted the course after the student cancelled. */
  course: payment.enrollment.course,
});

/** One page of the student's own payments. */
const getAllMine = async (studentId: string, query: PaymentQuery) => {
  const { payments, meta } = await getPage(
    { enrollment: { studentId } },
    query
  );
  return { payments: payments.map(toPublicPayment), meta };
};

/** One page of everyone's payments, with the student. Only for admins. */
const getAll = async (query: PaymentQuery) => {
  const { payments, meta } = await getPage({}, query);
  return {
    payments: payments.map((payment) => ({
      ...toPublicPayment(payment),
      student: payment.enrollment.student,
    })),
    meta,
  };
};

export const PaymentService = {
  getCheckoutUrl,
  confirm,
  closeCheckout,
  paymentChanged,
  handleWebhook,
  getAllMine,
  getAll,
};
