using System.Reflection;
using AjkTransportSystem.API.Controllers;
using AjkTransportSystem.API.Services;
using Microsoft.AspNetCore.Authorization;
using Xunit;

namespace AjkTransportSystem.Tests
{
    /// <summary>
    /// User-administration endpoints and the live tracking hub must never be open
    /// to anonymous callers (they were before: anyone could delete every admin).
    /// </summary>
    public class SecurityGuardTests
    {
        [Theory]
        [InlineData(nameof(AuthController.DeleteUser))]
        [InlineData(nameof(AuthController.DeleteAllAdmins))]
        [InlineData(nameof(AuthController.DeleteAllSuperAdmins))]
        [InlineData(nameof(AuthController.GetAllUsers))]
        [InlineData(nameof(AuthController.DeleteUserById))]
        [InlineData(nameof(AuthController.CreateAdmin))]
        public void UserAdministration_RequiresSuperAdmin(string action)
        {
            var method = typeof(AuthController).GetMethod(action, BindingFlags.Public | BindingFlags.Instance);
            Assert.NotNull(method);
            Assert.Null(method!.GetCustomAttribute<AllowAnonymousAttribute>());
            var authorize = method.GetCustomAttribute<AuthorizeAttribute>();
            Assert.NotNull(authorize);
            Assert.Equal("SuperAdmin", authorize!.Roles);
        }

        [Fact]
        public void SuperAdminController_RequiresSuperAdmin()
        {
            var authorize = typeof(SuperAdminController).GetCustomAttribute<AuthorizeAttribute>();
            Assert.NotNull(authorize);
            Assert.Equal("SuperAdmin", authorize!.Roles);
        }

        [Fact]
        public void LiveTrackingHub_RequiresSignedInUser()
        {
            Assert.NotNull(typeof(LiveTrackingHub).GetCustomAttribute<AuthorizeAttribute>());
        }
    }
}
