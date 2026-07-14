import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import User from "./models/User.js";
import { logger } from "./logger.js";

export function setupPassport() {
  if (!process.env.GOOGLE_CLIENT_ID) {
    logger.warn("Chưa cấu hình GOOGLE_CLIENT_ID — bỏ qua Google OAuth");
    return;
  }
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL,
      },
      async (_at, _rt, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          let user = await User.findOne({ $or: [{ googleId: profile.id }, { email }] });
          if (!user) {
            user = await User.create({
              email,
              name: profile.displayName,
              googleId: profile.id,
              isVerified: true,
            });
          } else if (!user.googleId) {
            user.googleId = profile.id;
            user.isVerified = true;
            await user.save();
          }
          done(null, user);
        } catch (err) {
          done(err);
        }
      }
    )
  );
}
