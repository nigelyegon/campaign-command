import {
  ConflictException,
  Injectable,
  UnauthorizedException
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { Prisma, User } from "@prisma/client";
import * as argon2 from "argon2";
import {
  createHash,
  randomBytes,
  randomUUID
} from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

const REFRESH_TOKEN_DAYS = Number(
  process.env.JWT_REFRESH_TTL_DAYS ?? 30
);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService
  ) { }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private createRefreshToken(): string {
    return randomBytes(48).toString("base64url");
  }

  private refreshExpiry(): Date {
    return new Date(
      Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000
    );
  }


  private async createSession(user: User) {
    const refreshToken = this.createRefreshToken();
    const familyId = randomUUID();

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        familyId,
        expiresAt: this.refreshExpiry()
      }
    });

    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email
    });

    const profile = await this.prisma.profile.findUnique({
      where: { userId: user.id },
      select: { avatarUrl: true }
    });

    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer",
      expiresIn: 900,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        profile: {
          avatarUrl: profile?.avatarUrl ?? null
        }
      }
    };
  }


  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id
    });

    let user: User;

    try {
      user = await this.prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash
        }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("An account with this email already exists");
      }

      throw error;
    }

    return this.createSession(user);
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email }
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const passwordValid = await argon2.verify(
      user.passwordHash,
      dto.password
    );

    if (!passwordValid) {
      throw new UnauthorizedException("Invalid email or password");
    }

    return this.createSession(user);
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashToken(refreshToken);

    const result = await this.prisma.$transaction(async (tx) => {
      const stored = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            include: {
              profile: {
                select: {
                  avatarUrl: true
                }
              }
            }
          }
        }
      });

      if (!stored) {
        return { status: "invalid" as const };
      }

      if (stored.revokedAt) {
        await tx.refreshToken.updateMany({
          where: {
            familyId: stored.familyId,
            revokedAt: null
          },
          data: { revokedAt: new Date() }
        });

        return { status: "reuse" as const };
      }

      if (stored.expiresAt <= new Date() || !stored.user.isActive) {
        await tx.refreshToken.updateMany({
          where: {
            familyId: stored.familyId,
            revokedAt: null
          },
          data: { revokedAt: new Date() }
        });

        return { status: "invalid" as const };
      }

      const revoked = await tx.refreshToken.updateMany({
        where: {
          id: stored.id,
          revokedAt: null
        },
        data: {
          revokedAt: new Date()
        }
      });

      if (revoked.count !== 1) {
        await tx.refreshToken.updateMany({
          where: {
            familyId: stored.familyId,
            revokedAt: null
          },
          data: { revokedAt: new Date() }
        });

        return { status: "reuse" as const };
      }

      const nextRefreshToken = this.createRefreshToken();

      await tx.refreshToken.create({
        data: {
          userId: stored.userId,
          tokenHash: this.hashToken(nextRefreshToken),
          familyId: stored.familyId,
          expiresAt: this.refreshExpiry()
        }
      });

      return {
        status: "success" as const,
        refreshToken: nextRefreshToken,
        user: stored.user
      };
    });

    if (result.status !== "success") {
      throw new UnauthorizedException(
        "Refresh token is invalid or has been revoked"
      );
    }

    const accessToken = await this.jwt.signAsync({
      sub: result.user.id,
      email: result.user.email
    });

    return {
      accessToken,
      refreshToken: result.refreshToken,
      tokenType: "Bearer",
      expiresIn: 900,
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        profile: {
          avatarUrl: result.user.profile?.avatarUrl ?? null
        }
      }
    };
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: this.hashToken(refreshToken),
        revokedAt: null
      },
      data: {
        revokedAt: new Date()
      }
    });

    return { message: "Logged out successfully" };
  }
}