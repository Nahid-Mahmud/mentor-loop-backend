import type { Prisma } from '@prisma/client';
import envVariables from '../../config/env';
import { logger } from '../../config/logger';
import { isMailerConfigured, sendEmail } from '../../config/mailer';
import { prisma } from '../../config/prisma';
import { platforms, toLabel, weekdays } from '../course/course.constant';

interface EmailContent {
  heading: string;
  intro: string;
  /** Labels and values, shown as a table. */
  rows: [label: string, value: string][];
  button: { label: string; url: string };
  note?: string;
  /** Tells the reader why they got this email. */
  footer: string;
}

const withDetails = {
  student: { select: { name: true, email: true } },
  course: {
    include: { instructor: { select: { name: true, email: true } } },
  },
  payment: true,
} satisfies Prisma.EnrollmentInclude;

type EnrollmentWithDetails = Prisma.EnrollmentGetPayload<{
  include: typeof withDetails;
}>;

interface PaidEnrollment {
  student: EnrollmentWithDetails['student'];
  course: NonNullable<EnrollmentWithDetails['course']>;
  payment: NonNullable<EnrollmentWithDetails['payment']>;
}

// These match the formats in the frontend.
const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});
const listFormatter = new Intl.ListFormat('en-GB');

/** Such as "Monday and Wednesday, 7:00 PM UTC". */
const formatWeekly = ({ days, startTime }: PaidEnrollment['course']) => {
  const dayNames = days.map((day) => toLabel(weekdays, day));
  const time = timeFormatter.format(new Date(`1970-01-01T${startTime}Z`));
  return `${listFormatter.format(dayNames)}, ${time} UTC`;
};

const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Users type names and course titles, so these must not become HTML. */
const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => htmlEntities[character]);

const toText = ({ heading, intro, rows, button, note, footer }: EmailContent) =>
  [
    heading,
    intro,
    rows.map(([label, value]) => `${label}: ${value}`).join('\n'),
    `${button.label}: ${button.url}`,
    ...(note ? [note] : []),
    footer,
  ].join('\n\n');

/** Uses tables and inline styles, because many email apps ignore other CSS. */
const toHtml = ({
  heading,
  intro,
  rows,
  button,
  note,
  footer,
}: EmailContent) => {
  const cell = 'padding:12px 0;border-bottom:1px solid #e1e7e5;font-size:14px;';
  const rowsHtml = rows
    .map(
      ([label, value]) => `<tr>
<td width="35%" valign="top" style="${cell}padding-right:16px;color:#586562;">${escapeHtml(label)}</td>
<td valign="top" style="${cell}font-weight:600;word-break:break-word;">${escapeHtml(value)}</td>
</tr>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f6f8f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f6f8f7;">
<tr>
<td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e1e7e5;font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#17211f;">
<tr>
<td style="padding:20px 24px;background-color:#0f6b63;font-size:18px;font-weight:700;color:#ffffff;">MentorLoop</td>
</tr>
<tr>
<td style="padding:32px 24px;">
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;">${escapeHtml(heading)}</h1>
<p style="margin:0 0 20px;font-size:16px;">${escapeHtml(intro)}</p>
<table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e1e7e5;">
${rowsHtml}
</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
<tr>
<td style="background-color:#0f6b63;border-radius:8px;">
<a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 24px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(button.label)}</a>
</td>
</tr>
</table>
${note ? `<p style="margin:20px 0 0;font-size:14px;color:#586562;">${escapeHtml(note)}</p>` : ''}
</td>
</tr>
<tr>
<td style="padding:16px 24px;background-color:#f6f8f7;border-top:1px solid #e1e7e5;font-size:12px;color:#586562;">${escapeHtml(footer)}</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;
};

const toStudentEmail = ({ student, course, payment }: PaidEnrollment) => {
  const sessions =
    course.sessionCount === 1 ? '1 session' : `${course.sessionCount} sessions`;
  const content: EmailContent = {
    heading: 'You are enrolled',
    intro: `Hi ${student.name}, your payment is confirmed and your seat in "${course.title}" is reserved.`,
    rows: [
      ['Course', course.title],
      ['Instructor', course.instructor.name],
      ['Platform', toLabel(platforms, course.platform)],
      ['Starts', dateFormatter.format(course.startDate)],
      ['Every week', formatWeekly(course)],
      ['Length', `${sessions}, ${course.sessionMinutes} minutes each`],
      ['Amount paid', priceFormatter.format(payment.amount)],
      ['Transaction ID', payment.transactionId ?? ''],
    ],
    button: {
      label: 'Go to your course',
      url: new URL(
        `/dashboard/student/courses/${course.id}`,
        envVariables.FRONTEND_URL
      ).toString(),
    },
    // The link is private and can change, so the email only says where to find it.
    note: 'You can find the meeting link for your live sessions on your course page.',
    footer:
      'You got this email because you enrolled in a course on MentorLoop.',
  };

  return {
    to: student.email,
    subject: `You are enrolled in ${course.title}`,
    text: toText(content),
    html: toHtml(content),
  };
};

/** Leaves out the student's email address, which instructors cannot see on the site either. */
const toInstructorEmail = ({ student, course, payment }: PaidEnrollment) => {
  const url = new URL(
    '/dashboard/instructor/students',
    envVariables.FRONTEND_URL
  );
  url.searchParams.set('course', course.id);

  const content: EmailContent = {
    heading: 'You have a new student',
    intro: `Hi ${course.instructor.name}, ${student.name} enrolled in "${course.title}" and paid.`,
    rows: [
      ['Student', student.name],
      ['Course', course.title],
      ['Starts', dateFormatter.format(course.startDate)],
      ['Every week', formatWeekly(course)],
      ['Seats left', `${course.seatsLeft} of ${course.totalSeats}`],
      ['Amount paid', priceFormatter.format(payment.amount)],
    ],
    button: { label: 'View your students', url: url.toString() },
    footer:
      'You got this email because you are the instructor of this course on MentorLoop.',
  };

  return {
    to: course.instructor.email,
    subject: `New enrollment in ${course.title}`,
    text: toText(content),
    html: toHtml(content),
  };
};

/**
 * Tells the student and the instructor about a paid enrollment.
 * Never throws, because the payment is already saved when this runs.
 */
export const sendEnrollmentEmails = async (enrollmentId: string) => {
  if (!isMailerConfigured) return;

  try {
    const enrollment = await prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: withDetails,
    });
    if (!enrollment?.course || !enrollment.payment) return;

    const { student, course, payment } = enrollment;
    const details = { student, course, payment };

    // One email that fails does not stop the other.
    const results = await Promise.allSettled([
      sendEmail(toStudentEmail(details)),
      sendEmail(toInstructorEmail(details)),
    ]);
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return;
      logger.error(
        {
          err: result.reason,
          enrollmentId,
          recipient: index === 0 ? 'student' : 'instructor',
        },
        'Enrollment email failed.'
      );
    });
  } catch (error) {
    logger.error({ err: error, enrollmentId }, 'Enrollment emails failed.');
  }
};
