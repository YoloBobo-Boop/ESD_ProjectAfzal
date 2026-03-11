using ESD_Project.Data;
using ESD_Project.Dtos;
using ESD_Project.Model;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using System.Security.Claims;

namespace ESD_Project.Controllers
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class BookingController : ControllerBase
    {
        private readonly ApplicationDBContext _context;

        public BookingController(ApplicationDBContext context)
        {
            _context = context;
        }

        private string? CurrentUsername => User.FindFirstValue(ClaimTypes.Name);
        private bool IsAdmin => User.IsInRole(UserRoles.Admin);

        [Authorize(Roles = UserRoles.Admin)]
        [HttpGet("all")]
        public IActionResult GetAll([FromQuery] string? username, [FromQuery] string? status, [FromQuery] string? location, [FromQuery] string? date)
        {
            var query = _context.Bookings!
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(username))
            {
                query = query.Where(b => b.BookedBy.Contains(username));
            }

            if (!string.IsNullOrWhiteSpace(status))
            {
                var normalizedStatus = NormalizeStatus(status);
                query = query.Where(b => b.BookingStatus == normalizedStatus);
            }

            if (!string.IsNullOrWhiteSpace(location))
            {
                query = query.Where(b => b.FacilityDescription.Contains(location));
            }

            if (!string.IsNullOrWhiteSpace(date))
            {
                query = query.Where(b => EF.Functions.Like(b.BookingDateFrom, $"{date}%") || EF.Functions.Like(b.BookingDateTo, $"{date}%"));
            }

            var bookings = query
                .OrderByDescending(b => b.Id)
                .ToList();

            return Ok(bookings);
        }

        [HttpGet("mine")]
        public IActionResult GetMine()
        {
            var username = CurrentUsername;
            if (string.IsNullOrWhiteSpace(username))
                return Unauthorized();

            var bookings = _context.Bookings!
                .Where(b => b.BookedBy == username)
                .OrderByDescending(b => b.Id)
                .ToList();

            return Ok(bookings);
        }

        [HttpGet("summary")]
        public IActionResult GetSummary()
        {
            var username = CurrentUsername;
            if (string.IsNullOrWhiteSpace(username))
                return Unauthorized();

            var query = IsAdmin
                ? _context.Bookings!.AsQueryable()
                : _context.Bookings!.Where(b => b.BookedBy == username);

            var bookings = query.ToList();

            return Ok(new
            {
                totalBookings = bookings.Count,
                pendingBookings = bookings.Count(b => b.BookingStatus == "Pending"),
                confirmedBookings = bookings.Count(b => b.BookingStatus == "Confirmed"),
                cancelledBookings = bookings.Count(b => b.BookingStatus == "Cancelled")
            });
        }

        [HttpGet("{id:int}")]
        public IActionResult GetById(int id)
        {
            var booking = _context.Bookings!.FirstOrDefault(e => e.Id == id);
            if (booking == null)
                return Problem(detail: $"Booking with id {id} is not found", statusCode: 404);

            if (!IsAdmin && booking.BookedBy != CurrentUsername)
                return Forbid();

            return Ok(booking);
        }

        [HttpPost]
        public IActionResult Post([FromBody] BookingDto bookingDto)
        {
            var username = CurrentUsername;
            if (string.IsNullOrWhiteSpace(username))
                return Unauthorized();

            var validationError = ValidateBookingDto(bookingDto, out var normalizedFrom, out var normalizedTo, out var normalizedStatus);
            if (validationError != null)
                return BadRequest(new { message = validationError });

            var booking = new Booking
            {
                FacilityDescription = bookingDto.FacilityDescription.Trim(),
                BookingDateFrom = normalizedFrom,
                BookingDateTo = normalizedTo,
                BookingStatus = normalizedStatus,
                BookedBy = username
            };

            _context.Bookings!.Add(booking);
            _context.SaveChanges();

            return CreatedAtAction(nameof(GetById), new { id = booking.Id }, booking);
        }

        [HttpPut("{id:int}")]
        public IActionResult Put(int id, [FromBody] BookingDto bookingDto)
        {
            var entity = _context.Bookings!.FirstOrDefault(e => e.Id == id);
            if (entity == null)
                return Problem(detail: $"Booking with id {id} is not found", statusCode: 404);

            if (!IsAdmin && entity.BookedBy != CurrentUsername)
                return Forbid();

            var validationError = ValidateBookingDto(bookingDto, out var normalizedFrom, out var normalizedTo, out var normalizedStatus);
            if (validationError != null)
                return BadRequest(new { message = validationError });

            entity.FacilityDescription = bookingDto.FacilityDescription.Trim();
            entity.BookingDateFrom = normalizedFrom;
            entity.BookingDateTo = normalizedTo;
            entity.BookingStatus = normalizedStatus;

            _context.SaveChanges();
            return Ok(entity);
        }

        [HttpDelete("{id:int}")]
        public IActionResult Delete(int id)
        {
            var entity = _context.Bookings!.FirstOrDefault(e => e.Id == id);
            if (entity == null)
                return Problem(detail: $"Booking with id {id} is not found", statusCode: 404);

            if (!IsAdmin && entity.BookedBy != CurrentUsername)
                return Forbid();

            _context.Bookings!.Remove(entity);
            _context.SaveChanges();

            return Ok(new { message = "Booking deleted successfully.", booking = entity });
        }

        private static string? ValidateBookingDto(
            BookingDto bookingDto,
            out string normalizedFrom,
            out string normalizedTo,
            out string normalizedStatus)
        {
            normalizedFrom = string.Empty;
            normalizedTo = string.Empty;
            normalizedStatus = string.Empty;

            if (string.IsNullOrWhiteSpace(bookingDto.FacilityDescription) ||
                string.IsNullOrWhiteSpace(bookingDto.BookingDateFrom) ||
                string.IsNullOrWhiteSpace(bookingDto.BookingDateTo))
            {
                return "Please fill in all required booking fields.";
            }

            if (!TryParseBookingDate(bookingDto.BookingDateFrom, out var fromDate) ||
                !TryParseBookingDate(bookingDto.BookingDateTo, out var toDate))
            {
                return "Please enter a valid booking date and time.";
            }

            if (fromDate >= toDate)
            {
                return "End date and time must be later than the start date and time.";
            }

            normalizedFrom = fromDate.ToString("yyyy-MM-ddTHH:mm:ss");
            normalizedTo = toDate.ToString("yyyy-MM-ddTHH:mm:ss");
            normalizedStatus = NormalizeStatus(bookingDto.BookingStatus);

            return null;
        }

        private static bool TryParseBookingDate(string input, out DateTime value)
        {
            var formats = new[]
            {
                "yyyy-MM-ddTHH:mm",
                "yyyy-MM-ddTHH:mm:ss",
                "yyyy-MM-dd HH:mm",
                "yyyy-MM-dd HH:mm:ss",
                "M/d/yyyy h:mm:ss tt",
                "M/d/yyyy h:mm tt",
                "dd/MM/yyyy HH:mm",
                "dd/MM/yyyy HH:mm:ss"
            };

            return DateTime.TryParseExact(input, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out value)
                || DateTime.TryParse(input, CultureInfo.InvariantCulture, DateTimeStyles.None, out value)
                || DateTime.TryParse(input, CultureInfo.CurrentCulture, DateTimeStyles.None, out value);
        }

        private static string NormalizeStatus(string? status)
        {
            if (string.IsNullOrWhiteSpace(status))
                return "Pending";

            return status.Trim().ToLowerInvariant() switch
            {
                "confirmed" => "Confirmed",
                "cancelled" => "Cancelled",
                _ => "Pending"
            };
        }
    }
}
