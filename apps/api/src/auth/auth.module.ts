import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { WebAuthController } from "./web-auth.controller";

const jwtSecret = process.env.JWT_ACCESS_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_ACCESS_SECRET is not configured");
}

@Module({
  imports: [
    PassportModule.register({
      defaultStrategy: "jwt"
    }),
    JwtModule.register({
      secret: jwtSecret,
      signOptions: {
        expiresIn: '30m'
      }
    })
  ],
  controllers: [AuthController, WebAuthController],
  providers: [AuthService, JwtStrategy]
})
export class AuthModule {}