import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { Strategy as LocalStrategy } from 'passport-local';
import { AuthService } from '../modules/auth/auth.service';
import { signUpRoleSchema } from '../modules/auth/auth.validation';
import envVariables from './env';

passport.use(
  new LocalStrategy(
    { usernameField: 'email' },
    async (email, password, done) => {
      try {
        const user = await AuthService.checkCredentials(email, password);
        done(null, user ?? false);
      } catch (error) {
        done(error);
      }
    }
  )
);

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL } =
  envVariables;

export const isGoogleConfigured = Boolean(
  GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
);

if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        callbackURL: GOOGLE_CALLBACK_URL,
        passReqToCallback: true,
      },
      async (req, _accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0];
          if (!email?.verified) return done(null, false);

          // The state looks like "<random>.<role>". See passportAuth.ts.
          const role = signUpRoleSchema.parse(
            String(req.query.state).split('.')[1]
          );

          const user = await AuthService.loginWithGoogle({
            googleId: profile.id,
            email: email.value,
            name: profile.displayName || email.value.split('@')[0],
            role,
          });
          done(null, user);
        } catch (error) {
          done(error);
        }
      }
    )
  );
}

export default passport;
