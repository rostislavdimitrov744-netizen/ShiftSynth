const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  USER_PREFERENCES,
  registerRequestSchema,
  loginRequestSchema,
  verifyEmailRequestSchema,
  verifyPhoneRequestSchema,
  forgotPasswordRequestSchema,
  resetPasswordRequestSchema,
  changePasswordRequestSchema,
  refreshTokenRequestSchema,
  toUserResponseDTO,
  toUserResponseListDTO,
  toAuthResponseDTO,
} = require('../src/dtos');
const { validateDto } = require('../src/middlewares/validate-dto.middleware');

function createMockResponse() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Auth Inbound Request DTOs (Zod)', () => {
  it('normalizes valid registration input, defaults userPreference, and strips mass-assignment fields', () => {
    const rawPayload = {
      email: '  Jane.Doe@Example.COM  ',
      username: '  jane_doe_99  ',
      fullName: '  Jane Doe  ',
      password: 'Str0ng#Password-1!',
      phoneNumber: '',
      // Attacker-supplied privileged / internal fields that MUST be stripped:
      siteRole: 'ADMIN',
      isEmailVerified: true,
      isPhoneVerified: true,
      passwordHash: 'forged_hash',
      id: '00000000-0000-0000-0000-000000000000',
      createdAt: '2020-01-01T00:00:00.000Z',
    };

    const result = registerRequestSchema.safeParse(rawPayload);
    assert.equal(result.success, true);
    assert.deepEqual(result.data, {
      email: 'jane.doe@example.com',
      username: 'jane_doe_99',
      fullName: 'Jane Doe',
      password: 'Str0ng#Password-1!',
      phoneNumber: null,
      userPreference: 'BOTH',
    });
    assert.equal('siteRole' in result.data, false);
    assert.equal('isEmailVerified' in result.data, false);
    assert.equal('isPhoneVerified' in result.data, false);
    assert.equal('passwordHash' in result.data, false);
    assert.equal('id' in result.data, false);
  });

  it('accepts valid phone numbers and all UserPreference enum values', () => {
    for (const pref of USER_PREFERENCES) {
      const result = registerRequestSchema.safeParse({
        email: 'user@example.com',
        username: 'valid_user',
        fullName: 'Valid User',
        password: 'Valid_Password1!',
        phoneNumber: '+15551234567',
        userPreference: pref,
      });
      assert.equal(result.success, true);
      assert.equal(result.data.userPreference, pref);
      assert.equal(result.data.phoneNumber, '+15551234567');
    }
  });

  it('rejects missing fullName, invalid email, invalid username, invalid phone, and invalid enum', () => {
    const result = registerRequestSchema.safeParse({
      email: 'not-an-email',
      username: 'ab', // too short (< 3)
      // fullName missing
      password: 'Valid#Password1',
      phoneNumber: '123', // invalid phone format
      userPreference: 'SUPERUSER',
    });

    assert.equal(result.success, false);
    const fields = new Set(result.error.issues.map((i) => i.path.join('.')));
    assert.equal(fields.has('email'), true);
    assert.equal(fields.has('username'), true);
    assert.equal(fields.has('fullName'), true);
    assert.equal(fields.has('phoneNumber'), true);
    assert.equal(fields.has('userPreference'), true);
  });

  it('enforces password complexity rules and allows broad special characters', () => {
    const weakPasswords = [
      'Short1!', // < 8 chars
      'alllowercase1!', // missing uppercase
      'ALLUPPERCASE1!', // missing lowercase
      'NoNumbersHere!', // missing digit
      'NoSpecialChar12', // missing special char
      'A'.repeat(73) + 'a1!', // > 72 chars
    ];

    for (const pwd of weakPasswords) {
      const res = registerRequestSchema.safeParse({
        email: 'user@example.com',
        username: 'valid_user',
        fullName: 'Valid User',
        password: pwd,
      });
      assert.equal(res.success, false, `Expected weak password "${pwd}" to fail`);
    }

    // Special chars outside the old narrow `@$!%*?&` subset must succeed
    const goodPasswords = ['MyPass#2026', 'MyPass-2026', 'MyPass_2026', 'MyPass.2026', 'MyPass+2026'];
    for (const pwd of goodPasswords) {
      const res = registerRequestSchema.safeParse({
        email: 'user@example.com',
        username: 'valid_user',
        fullName: 'Valid User',
        password: pwd,
      });
      assert.equal(res.success, true, `Expected valid password "${pwd}" to pass`);
    }
  });

  it('enforces schema length bounds matching Prisma VarChar limits', () => {
    const result = registerRequestSchema.safeParse({
      email: `${'a'.repeat(250)}@example.com`, // > 255
      username: 'u'.repeat(51), // > 50
      fullName: 'n'.repeat(101), // > 100
      password: 'Valid#Password1',
    });

    assert.equal(result.success, false);
    const fields = new Set(result.error.issues.map((i) => i.path.join('.')));
    assert.equal(fields.has('email'), true);
    assert.equal(fields.has('username'), true);
    assert.equal(fields.has('fullName'), true);
  });

  it('validates login, token verification, forgot/reset/change password, and refresh token DTOs', () => {
    assert.equal(
      loginRequestSchema.safeParse({ identifier: ' jane_doe ', password: 'any-password' }).success,
      true
    );
    assert.equal(loginRequestSchema.safeParse({ identifier: '', password: '' }).success, false);

    assert.equal(verifyEmailRequestSchema.safeParse({ token: 'tok_123' }).success, true);
    assert.equal(verifyPhoneRequestSchema.safeParse({ token: 'tok_123' }).success, true);
    assert.equal(verifyEmailRequestSchema.safeParse({ token: '   ' }).success, false);

    const forgot = forgotPasswordRequestSchema.safeParse({ email: '  USER@Example.COM ' });
    assert.equal(forgot.success, true);
    assert.equal(forgot.data.email, 'user@example.com');

    assert.equal(
      resetPasswordRequestSchema.safeParse({ token: 'tok_123', newPassword: 'New#Password1' })
        .success,
      true
    );

    // changePasswordRequestSchema rejects identical currentPassword and newPassword
    const samePwd = changePasswordRequestSchema.safeParse({
      currentPassword: 'Same#Password1',
      newPassword: 'Same#Password1',
    });
    assert.equal(samePwd.success, false);
    assert.equal(samePwd.error.issues[0].path[0], 'newPassword');

    const diffPwd = changePasswordRequestSchema.safeParse({
      currentPassword: 'Old#Password1',
      newPassword: 'New#Password2',
    });
    assert.equal(diffPwd.success, true);

    assert.equal(refreshTokenRequestSchema.safeParse({ refreshToken: 'jwt.refresh.tok' }).success, true);
  });
});

describe('validateDto Middleware', () => {
  it('sanitizes req.body, populates req.validated, and calls next() on valid input', () => {
    const middleware = validateDto(registerRequestSchema);
    const req = {
      body: {
        email: '  Alice@Example.com ',
        username: 'alice_01',
        fullName: 'Alice Smith',
        password: 'Alice#Password1',
        siteRole: 'ADMIN',
      },
    };
    const res = createMockResponse();
    let nextCalledWith;
    const next = (err) => {
      nextCalledWith = err ?? 'called';
    };

    middleware(req, res, next);

    assert.equal(nextCalledWith, 'called');
    assert.equal(req.body.email, 'alice@example.com');
    assert.equal('siteRole' in req.body, false);
    assert.deepEqual(req.validated.body, req.body);
  });

  it('returns 400 with structured field errors and skips next() when validation fails', () => {
    const middleware = validateDto(registerRequestSchema);
    const req = { body: { email: 'bad' } };
    const res = createMockResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, 'Validation failed');
    assert.ok(Array.isArray(res.body.errors));
    assert.ok(res.body.errors.length > 0);
    assert.ok(res.body.errors.every((e) => typeof e.field === 'string' && typeof e.message === 'string'));
  });

  it('handles undefined req.body gracefully without throwing 500', () => {
    const middleware = validateDto(loginRequestSchema);
    const req = {};
    const res = createMockResponse();
    let nextCalled = false;

    middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 400);
  });

  it('handles Express 5 read-only req.query getter without throwing TypeError', () => {
    const middleware = validateDto(verifyEmailRequestSchema, 'query');
    const req = {};
    Object.defineProperty(req, 'query', {
      get() {
        return { token: '  email_tok_123  ', extra: 'ignored' };
      },
      configurable: true,
    });
    const res = createMockResponse();
    let nextCalledWith;

    middleware(req, res, (err) => {
      nextCalledWith = err ?? 'called';
    });

    assert.equal(nextCalledWith, 'called');
    assert.deepEqual(req.query, { token: 'email_tok_123' });
    assert.deepEqual(req.validated.query, { token: 'email_tok_123' });
  });

  it('forwards unexpected schema exceptions to Express error handler via next(err)', () => {
    const brokenSchema = {
      safeParse() {
        throw new Error('Unexpected schema crash');
      },
    };
    const middleware = validateDto(brokenSchema);
    const req = { body: {} };
    const res = createMockResponse();
    let forwardedError = null;

    middleware(req, res, (err) => {
      forwardedError = err;
    });

    assert.ok(forwardedError instanceof Error);
    assert.equal(forwardedError.message, 'Unexpected schema crash');
  });
});

describe('User Outbound Response DTOs', () => {
  it('strips passwordHash and any unknown/internal fields from user records', () => {
    const createdAt = new Date('2026-12-09T12:00:00.000Z');
    const dbUser = {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'alice@example.com',
      phoneNumber: null,
      username: 'alice_01',
      fullName: 'Alice Smith',
      passwordHash: '$2b$12$supersecrethashvalue',
      isPhoneVerified: false,
      isEmailVerified: true,
      userPreference: 'SELL_SERVICES',
      siteRole: 'USER',
      createdAt,
      internalSecret: 'should_never_leak',
    };

    const safeUser = toUserResponseDTO(dbUser);
    assert.deepEqual(safeUser, {
      id: '11111111-1111-1111-1111-111111111111',
      email: 'alice@example.com',
      phoneNumber: null,
      username: 'alice_01',
      fullName: 'Alice Smith',
      isPhoneVerified: false,
      isEmailVerified: true,
      userPreference: 'SELL_SERVICES',
      siteRole: 'USER',
      createdAt,
    });
    assert.equal('passwordHash' in safeUser, false);
    assert.equal('internalSecret' in safeUser, false);

    assert.equal(toUserResponseDTO(null), null);
    assert.equal(toUserResponseListDTO([dbUser]).length, 1);

    const authResp = toAuthResponseDTO({
      user: dbUser,
      accessToken: 'acc_tok',
      refreshToken: 'ref_tok',
    });
    assert.equal(authResp.accessToken, 'acc_tok');
    assert.equal(authResp.refreshToken, 'ref_tok');
    assert.equal('passwordHash' in authResp.user, false);
  });
});
