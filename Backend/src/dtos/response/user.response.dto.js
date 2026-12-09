/**
 * Outbound DTO mappers for the `users` table and authentication responses.
 * Explicitly whitelists safe View fields so `passwordHash` and internal secrets
 * are never serialized to clients.
 */

/**
 * Serializes a User model record into a safe public Outbound DTO.
 *
 * @param {object | null | undefined} user
 * @returns {object | null}
 */
function toUserResponseDTO(user) {
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    phoneNumber: user.phoneNumber ?? null,
    username: user.username,
    fullName: user.fullName,
    isPhoneVerified: Boolean(user.isPhoneVerified),
    isEmailVerified: Boolean(user.isEmailVerified),
    userPreference: user.userPreference,
    siteRole: user.siteRole,
    createdAt: user.createdAt,
  };
}

/**
 * Serializes an array of User model records into safe Outbound DTOs.
 *
 * @param {Array<object>} [users=[]]
 * @returns {Array<object>}
 */
function toUserResponseListDTO(users = []) {
  if (!Array.isArray(users)) return [];
  return users.map(toUserResponseDTO);
}

/**
 * Serializes an authenticated session payload (user + JWT tokens).
 *
 * @param {object} params
 * @param {object} params.user
 * @param {string} params.accessToken
 * @param {string} [params.refreshToken]
 */
function toAuthResponseDTO({ user, accessToken, refreshToken }) {
  return {
    user: toUserResponseDTO(user),
    accessToken,
    ...(refreshToken !== undefined ? { refreshToken } : {}),
  };
}

module.exports = {
  toUserResponseDTO,
  toUserResponseListDTO,
  toAuthResponseDTO,
};
