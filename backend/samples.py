"""Built-in sample client requests for demonstration and testing (from CODECRAFTERS.pdf)."""

SAMPLE_SCENARIOS = [
    {
        "id": "student-management",
        "title": "Student Management Website (PDF Benchmark)",
        "client_name": "Sunrise Academy",
        "source_channel": "whatsapp",
        "raw_text": (
            "Build a modern student management website within 7 days, "
            "with student login, attendance management and parent updates."
        ),
        "follow_up_text": (
            "Quick update: let's keep it static and simple without login for students, "
            "launch within 3 days, and make sure parents get instant SMS notifications."
        ),
    },
    {
        "id": "freelance-booking",
        "title": "Clinic Appointment & Payment Portal",
        "client_name": "CarePlus Clinic",
        "source_channel": "email",
        "raw_text": (
            "Hi! We need a simple, user-friendly website ASAP where patients can book doctor appointments, "
            "make online payment during checkout, and view an admin dashboard for doctors. "
            "Make it look very modern and scalable."
        ),
        "follow_up_text": (
            "Update from meeting: doctors want email-only reminders, and please add automated PDF invoices."
        ),
    },
]
