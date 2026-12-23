import crypto from 'crypto';
import StatusCodes from 'http-status-codes';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import envVariables from '../config/env';
import { AppError } from '../errors/AppError';

/** The role is not in the token, because it can change after login. */
export interface TokenPayload {
  id: string;
  tokenVersion: number;
}

const sign = (payload: TokenPayload, secret: string, expiresIn: string) =>
  jwt.sign({ id: payload.id, tokenVersion: payload.tokenVersion }, secret, {
    algorithm: 'HS256',
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });

const verify = (token: string, secret: string): TokenPayload => {
  try {
    return jwt.verify(token, secret, {
      algorithms: ['HS256'],
    }) as unknown as TokenPayload;
  } catch {
    throw new AppError(
      StatusCodes.UNAUTHORIZED,
      'Your session is invalid or has expired. Log in again.'
    );
  }
};

export const createTokens = (payload: TokenPayload) => ({
  accessToken: sign(
    payload,
    envVariables.ACCESS_TOKEN_JWT_SECRET,
    envVariables.ACCESS_TOKEN_JWT_EXPIRATION
  ),
  refreshToken: sign(
    payload,
    envVariables.REFRESH_TOKEN_JWT_SECRET,
    envVariables.REFRESH_TOKEN_JWT_EXPIRATION
  ),
});

export const verifyAccessToken = (token: string) =>
  verify(token, envVariables.ACCESS_TOKEN_JWT_SECRET);

export const verifyRefreshToken = (token: string) =>
  verify(token, envVariables.REFRESH_TOKEN_JWT_SECRET);

/** The random id makes every reset token different. */
export const createResetToken = (userId: string) =>
  jwt.sign({ userId }, envVariables.FORGET_PASSWORD_TOKEN_JWT_SECRET, {
    algorithm: 'HS256',
    jwtid: crypto.randomUUID(),
    expiresIn:
      envVariables.FORGET_PASSWORD_TOKEN_JWT_EXPIRATION as SignOptions['expiresIn'],
  });

export const isValidResetToken = (token: string) => {
  try {
    jwt.verify(token, envVariables.FORGET_PASSWORD_TOKEN_JWT_SECRET, {
      algorithms: ['HS256'],
    });
    return true;
  } catch {
    return false;
  }
};

/** Reads when a token made by this file expires. Does not check the signature. */
export const getTokenExpiry = (token: string) => {
  const { exp } = jwt.decode(token) as JwtPayload;
  return new Date((exp as number) * 1000);
};
