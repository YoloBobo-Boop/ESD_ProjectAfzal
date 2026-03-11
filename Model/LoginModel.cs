using System.ComponentModel.DataAnnotations;

namespace ESD_Project.Model
{
    public class LoginModel
    {
        [Required(ErrorMessage = "User name is required.")]
        public string? Username { get; set; }

        [Required(ErrorMessage = "User name is required.")]
        public string? Password { get; set; }
    }
}
