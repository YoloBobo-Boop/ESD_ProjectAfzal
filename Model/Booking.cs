using System.ComponentModel.DataAnnotations;

namespace ESD_Project.Model
{
    public class Booking
    {
        [Key]

        public int Id { get; set; }

        public string FacilityDescription {  get; set; }

        public string BookingDateFrom { get; set; }

        public string BookingDateTo  { get; set; }

        public string BookedBy { get; set; }

        public string BookingStatus { get; set; }

        
    }
}
