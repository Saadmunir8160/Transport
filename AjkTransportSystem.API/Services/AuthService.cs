using System.Security.Cryptography;
using System.Text;

namespace AjkTransportSystem.API.Services
{
    /// <summary>
    /// Password hashing. New hashes are salted PBKDF2-SHA256 (100,000 iterations),
    /// stored as "pbkdf2$iterations$salt$hash". Older accounts have an unsalted
    /// SHA-256 hash: it still verifies, and is replaced on the next successful login
    /// (see <see cref="NeedsUpgrade"/>), so nobody is locked out.
    /// </summary>
    public class AuthService
    {
        private const string Prefix = "pbkdf2";
        private const int Iterations = 100_000;
        private const int SaltBytes = 16;
        private const int HashBytes = 32;

        public static string HashPassword(string password)
        {
            var salt = RandomNumberGenerator.GetBytes(SaltBytes);
            var hash = Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(password), salt, Iterations, HashAlgorithmName.SHA256, HashBytes);
            return $"{Prefix}${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
        }

        public static bool VerifyPassword(string password, string hash)
        {
            if (string.IsNullOrEmpty(hash) || password == null) return false;
            var parts = hash.Split('$');
            if (parts.Length == 4 && parts[0] == Prefix && int.TryParse(parts[1], out var iterations))
            {
                try
                {
                    var salt = Convert.FromBase64String(parts[2]);
                    var expected = Convert.FromBase64String(parts[3]);
                    var actual = Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(password), salt, iterations, HashAlgorithmName.SHA256, expected.Length);
                    return CryptographicOperations.FixedTimeEquals(actual, expected);
                }
                catch (FormatException)
                {
                    return false;
                }
            }
            // legacy: unsalted SHA-256 (accounts created before this change)
            var legacy = Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(password)));
            return CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(legacy), Encoding.UTF8.GetBytes(hash));
        }

        /// <summary>True for an old SHA-256 hash: re-hash the password after a successful login.</summary>
        public static bool NeedsUpgrade(string hash) => !string.IsNullOrEmpty(hash) && !hash.StartsWith(Prefix + "$", StringComparison.Ordinal);
    }
}
