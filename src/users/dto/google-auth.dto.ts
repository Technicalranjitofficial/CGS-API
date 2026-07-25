import { IsEmail, IsString, IsOptional } from 'class-validator';

/**
 * Payload sent by the Next.js frontend when a user signs in with Google.
 * Called from NextAuth's signIn callback — no password involved.
 */
export class GoogleAuthDto {
  @IsEmail()
  email: string;

  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  avatar?: string;

  /** Google's unique account ID — stored for deduplication and future use */
  @IsString()
  @IsOptional()
  googleId?: string;
}
