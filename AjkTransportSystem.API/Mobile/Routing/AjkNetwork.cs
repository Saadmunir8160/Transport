namespace AjkTransportSystem.API.Mobile.Routing
{
    /// <summary>
    /// Starting road network of Azad Kashmir for the Dijkstra route engine (seed
    /// data for the RidePlaces / RideRoads tables; admins correct it afterwards).
    ///
    /// Honesty note (also shown in the admin): coordinates were placed by hand
    /// from the map and are approximate, and no segment has a measured length
    /// yet, so every distance is ESTIMATED from the coordinates and the terrain
    /// winding factor. Urdu names are drafts for native-speaker review.
    /// </summary>
    public static class AjkNetwork
    {
        public static readonly PlaceNode[] Places =
        {
            // Muzaffarabad city
            new("mzd", "Muzaffarabad City (Madina Market)", "مظفرآباد شہر (مدینہ مارکیٹ)", "Muzaffarabad", 34.37, 73.4711, "city"),
            new("mzd_upper_adda", "Upper Adda", "اپر اڈا", "Muzaffarabad", 34.3742, 73.4765, "adda"),
            new("mzd_chattar", "Chattar", "چھتر", "Muzaffarabad", 34.3815, 73.4898, "local"),
            new("mzd_cmh", "CMH Muzaffarabad", "سی ایم ایچ مظفرآباد", "Muzaffarabad", 34.3752, 73.4662, "hospital"),
            new("mzd_domel", "Domel", "ڈومیل", "Muzaffarabad", 34.356, 73.4688, "local"),
            new("mzd_uajk", "University of AJK (Chehla)", "جامعہ آزاد کشمیر (چھلہ)", "Muzaffarabad", 34.3605, 73.4585, "education"),
            new("mzd_ambore", "Ambore", "امبور", "Muzaffarabad", 34.346, 73.497, "local"),
            new("pir_chinasi", "Pir Chinasi", "پیر چناسی", "Muzaffarabad", 34.387, 73.545, "tourist"),
            // Neelum valley
            new("patika", "Patika", "پٹیکا", "Muzaffarabad", 34.48, 73.57, "town"),
            new("nauseri", "Nauseri", "نوسیری", "Neelum", 34.52, 73.66, "town"),
            new("kundal_shahi", "Kundal Shahi", "کنڈل شاہی", "Neelum", 34.555, 73.81, "town"),
            new("athmuqam", "Athmuqam", "اٹھمقام", "Neelum", 34.582, 73.907, "city"),
            new("keran", "Keran", "کیرن", "Neelum", 34.646, 73.958, "town"),
            new("sharda", "Sharda", "شاردا", "Neelum", 34.793, 74.188, "town"),
            new("kel", "Kel", "کیل", "Neelum", 34.83, 74.35, "town"),
            // Jhelum valley
            new("garhi_dupatta", "Garhi Dupatta", "گڑھی دوپٹہ", "Muzaffarabad", 34.222, 73.615, "town"),
            new("hattian", "Hattian Bala", "ہٹیاں بالا", "Hattian", 34.169, 73.744, "city"),
            new("chakothi", "Chakothi", "چکوٹھی", "Hattian", 34.105, 73.885, "town"),
            new("leepa", "Leepa", "لیپہ", "Hattian", 34.31, 73.91, "town"),
            // Bagh / Poonch / Sudhnoti / Haveli
            new("kohala", "Kohala", "کوہالہ", "Muzaffarabad", 34.095, 73.498, "town"),
            new("chikar", "Chikar", "چکار", "Muzaffarabad", 34.165, 73.665, "town"),
            new("sudhan_gali", "Sudhan Gali", "سدھن گلی", "Bagh", 34.07, 73.72, "town"),
            new("dhirkot", "Dhirkot", "دھیرکوٹ", "Bagh", 34.003, 73.59, "town"),
            new("bagh", "Bagh", "باغ", "Bagh", 33.9811, 73.7761, "city"),
            new("haveli", "Forward Kahuta", "فارورڈ کہوٹہ", "Haveli", 33.87, 74.09, "city"),
            new("rawalakot", "Rawalakot", "راولاکوٹ", "Poonch", 33.8578, 73.7604, "city"),
            new("banjosa", "Banjosa", "بنجوسہ", "Poonch", 33.81, 73.82, "tourist"),
            new("hajira", "Hajira", "ہجیرہ", "Poonch", 33.772, 73.896, "town"),
            new("abbaspur", "Abbaspur", "عباس پور", "Poonch", 33.81, 74.0, "town"),
            new("pallandri", "Pallandri", "پلندری", "Sudhnoti", 33.715, 73.687, "city"),
            new("azad_pattan", "Azad Pattan", "آزاد پتن", "Sudhnoti", 33.73, 73.6, "town"),
            new("trarkhal", "Trarkhal", "تراڑ کھل", "Sudhnoti", 33.7, 73.78, "town"),
            // Kotli
            new("tatta_pani", "Tatta Pani", "تتہ پانی", "Kotli", 33.63, 73.93, "town"),
            new("kotli", "Kotli", "کوٹلی", "Kotli", 33.518, 73.902, "city"),
            new("sehnsa", "Sehnsa", "سہنسہ", "Kotli", 33.53, 73.74, "town"),
            new("khoi_ratta", "Khoi Ratta", "کھوئی رٹہ", "Kotli", 33.37, 74.07, "town"),
            new("gulpur", "Gulpur", "گلپور", "Kotli", 33.43, 73.85, "town"),
            // Mirpur / Bhimber
            new("dadyal", "Dadyal", "ڈڈیال", "Mirpur", 33.285, 73.7, "town"),
            new("chakswari", "Chakswari", "چکسواری", "Mirpur", 33.24, 73.8, "town"),
            new("islamgarh", "Islamgarh", "اسلام گڑھ", "Mirpur", 33.24, 73.91, "town"),
            new("mirpur", "Mirpur City (Chowk Shaheedan)", "میرپور شہر (چوک شہیداں)", "Mirpur", 33.1478, 73.7519, "city"),
            new("mirpur_f1", "Sector F-1 Mirpur", "سیکٹر ایف ون میرپور", "Mirpur", 33.156, 73.742, "local"),
            new("mirpur_must", "MUST University", "مسٹ یونیورسٹی", "Mirpur", 33.142, 73.767, "education"),
            new("mangla", "Mangla Dam", "منگلا ڈیم", "Mirpur", 33.144, 73.645, "tourist"),
            new("jatlan", "Jatlan", "جاتلاں", "Mirpur", 33.06, 73.82, "town"),
            new("bhimber", "Bhimber", "بھمبر", "Bhimber", 32.9747, 74.079, "city"),
            new("barnala", "Barnala", "برنالہ", "Bhimber", 32.94, 73.93, "town"),
            new("samahni", "Samahni", "سماہنی", "Bhimber", 33.05, 74.27, "town"),
        };

        private static readonly (string From, string To, string Road, string Terrain)[] SegmentRows =
        {
            // inside Muzaffarabad
            ("mzd", "mzd_upper_adda", "Shaheed Gali Rd", "city"),
            ("mzd", "mzd_cmh", "CMH Rd", "city"),
            ("mzd", "mzd_domel", "Domel Rd", "city"),
            ("mzd_upper_adda", "mzd_chattar", "Chattar Rd", "city"),
            ("mzd_cmh", "mzd_uajk", "Chehla Bridge Rd", "city"),
            ("mzd_domel", "mzd_uajk", "Chehla Rd", "city"),
            ("mzd_domel", "mzd_ambore", "Jhelum Valley Rd", "city"),
            ("mzd_chattar", "pir_chinasi", "Pir Chinasi Rd", "mountain"),
            // Neelum road
            ("mzd_upper_adda", "patika", "Neelum Rd", "mountain"),
            ("patika", "nauseri", "Neelum Rd", "mountain"),
            ("nauseri", "kundal_shahi", "Neelum Rd", "mountain"),
            ("kundal_shahi", "athmuqam", "Neelum Rd", "mountain"),
            ("athmuqam", "keran", "Neelum Rd", "mountain"),
            ("athmuqam", "sharda", "Neelum Rd", "mountain"),
            ("sharda", "kel", "Neelum Rd", "mountain"),
            // Jhelum valley
            ("mzd_ambore", "garhi_dupatta", "Jhelum Valley Rd", "hill"),
            ("garhi_dupatta", "hattian", "Jhelum Valley Rd", "hill"),
            ("hattian", "chakothi", "Jhelum Valley Rd", "hill"),
            ("hattian", "leepa", "Leepa Rd", "mountain"),
            ("garhi_dupatta", "chikar", "Chikar Rd", "hill"),
            // Kohala / Bagh / Poonch / Sudhnoti
            ("mzd_domel", "kohala", "Kohala Rd", "hill"),
            ("kohala", "dhirkot", "Dhirkot Rd", "hill"),
            ("dhirkot", "bagh", "Bagh Rd", "hill"),
            ("mzd_chattar", "chikar", "Chikar Rd", "mountain"),
            ("chikar", "sudhan_gali", "Sudhan Gali Rd", "mountain"),
            ("sudhan_gali", "bagh", "Sudhan Gali Rd", "mountain"),
            ("bagh", "haveli", "Haveli Rd", "mountain"),
            ("bagh", "rawalakot", "Bagh–Rawalakot Rd", "hill"),
            ("rawalakot", "banjosa", "Banjosa Rd", "hill"),
            ("rawalakot", "hajira", "Hajira Rd", "hill"),
            ("banjosa", "hajira", "Banjosa–Hajira Rd", "hill"),
            ("hajira", "abbaspur", "Abbaspur Rd", "hill"),
            ("rawalakot", "pallandri", "Khaigala Rd", "hill"),
            ("pallandri", "azad_pattan", "Azad Pattan Rd", "hill"),
            ("pallandri", "trarkhal", "Trarkhal Rd", "hill"),
            ("trarkhal", "hajira", "Trarkhal–Hajira Rd", "hill"),
            // Kotli
            ("hajira", "tatta_pani", "Tatta Pani Rd", "hill"),
            ("tatta_pani", "kotli", "Kotli Rd", "hill"),
            ("kotli", "sehnsa", "Sehnsa Rd", "hill"),
            ("kotli", "khoi_ratta", "Khoi Ratta Rd", "hill"),
            ("kotli", "gulpur", "Mirpur–Kotli Rd", "hill"),
            // Mirpur / Bhimber
            ("gulpur", "chakswari", "Mirpur–Kotli Rd", "plain"),
            ("sehnsa", "dadyal", "Dadyal Rd", "hill"),
            ("dadyal", "mirpur", "Dadyal Rd", "plain"),
            ("dadyal", "chakswari", "Chakswari Rd", "plain"),
            ("chakswari", "mirpur", "Mirpur–Kotli Rd", "plain"),
            ("chakswari", "islamgarh", "Islamgarh Rd", "plain"),
            ("islamgarh", "mirpur", "Islamgarh Rd", "plain"),
            ("islamgarh", "khoi_ratta", "Khoi Ratta Rd", "hill"),
            ("mirpur", "mirpur_f1", "Allama Iqbal Rd", "city"),
            ("mirpur", "mirpur_must", "MUST Rd", "city"),
            ("mirpur_f1", "mangla", "Mangla Rd", "plain"),
            ("mirpur", "jatlan", "Jatlan Rd", "plain"),
            ("jatlan", "bhimber", "Bhimber Rd", "plain"),
            ("bhimber", "barnala", "Barnala Rd", "plain"),
            ("bhimber", "samahni", "Samahni Rd", "hill"),
        };

        public static readonly RoadSegment[] Segments =
            SegmentRows.Select(s => new RoadSegment($"{s.From}--{s.To}", s.From, s.To, s.Road, s.Terrain)).ToArray();
    }
}
