using AjkTransportSystem.API.Mobile.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace AjkTransportSystem.Tests
{
    public class GoogleRoutesTests
    {
        [Fact]
        public void Decodes_googles_documented_example()
        {
            // https://developers.google.com/maps/documentation/utilities/polylinealgorithm
            var points = GoogleRoutes.Decode("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
            Assert.Equal(3, points.Count);
            Assert.Equal(38.5, points[0].Lat, 5);
            Assert.Equal(-120.2, points[0].Lng, 5);
            Assert.Equal(40.7, points[1].Lat, 5);
            Assert.Equal(-120.95, points[1].Lng, 5);
            Assert.Equal(43.252, points[2].Lat, 5);
            Assert.Equal(-126.453, points[2].Lng, 5);
        }

        [Fact]
        public async Task Without_a_key_returns_no_shape_and_calls_nothing()
        {
            var routes = new GoogleRoutes(new ConfigurationBuilder().Build(), NullLogger<GoogleRoutes>.Instance);
            Assert.False(routes.Configured);
            Assert.Null(await routes.RoadShape(new(34.37, 73.47), new(33.15, 73.75)));
        }
    }
}
