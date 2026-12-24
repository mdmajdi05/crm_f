// Test-only environment. Nothing here is a real secret or a reachable service.
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";
process.env.APP_ORIGIN ??= "http://localhost:3000";
process.env.JWT_ACCESS_SECRET ??= "test-jwt-access-secret-at-least-32-bytes";
process.env.OTP_PEPPER ??= "test-otp-pepper-at-least-32-bytes";
process.env.RESEND_API_KEY ??= "re_test_key";
process.env.RESEND_WEBHOOK_SECRET ??= "whsec_dGVzdC1zZWNyZXQ=";
process.env.AUTH_FROM_EMAIL ??= "NegBuy ERP <no-reply@test.local>";
process.env.CLOUDINARY_CLOUD_NAME ??= "test-cloud";
process.env.CLOUDINARY_API_KEY ??= "test-key";
process.env.CLOUDINARY_API_SECRET ??= "test-secret";
process.env.SEED_SUPERADMIN_EMAIL ??= "admin@test.local";
process.env.SEED_SUPERADMIN_PASSWORD ??= "test-password-123";
