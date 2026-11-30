import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { trustedClientIp, withinRateLimit } from '@/lib/auth-security';

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: '/auth/signin',
  },
  secret: process.env.NEXTAUTH_SECRET,
  trustHost: true,
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, request) {
        if (typeof credentials?.email !== 'string' || typeof credentials?.password !== 'string') {
          return null;
        }

        if (credentials.email.length > 254 || Buffer.byteLength(credentials.password, 'utf8') > 72) return null;
        const allowed = await withinRateLimit('signin-account', credentials.email, 10, 15 * 60);
        const ip = trustedClientIp(request);
        const ipAllowed = !ip || await withinRateLimit('signin-ip', ip, 100, 15 * 60);
        if (!allowed || !ipAllowed) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.trim() },
        });

        if (!user) {
          return null;
        }

        const isPasswordValid = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isPasswordValid) {
          return null;
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.sessionVersion = user.sessionVersion;
      } else if (typeof token.id === 'string') {
        const account = await prisma.user.findUnique({ where: { id: token.id }, select: { sessionVersion: true } });
        if (!account || account.sessionVersion !== (token.sessionVersion ?? 0)) return null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session?.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
});
