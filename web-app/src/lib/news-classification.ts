import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { normalizeKaswilOverride } from "@/lib/kaswil-classification";
import type { NewsItem, SentimentType, SeverityType } from "@/types/news";

export const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
export const MAX_CUSTOM_DOMAINS = 500;
export const MIN_NEWS_PUBLISHED_DATE_WIB = "2026-01-01";

export function isNewsPublishedInAllowedRange(publishedAt: string): boolean {
  const datePart = (publishedAt || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return false;
  return datePart >= MIN_NEWS_PUBLISHED_DATE_WIB;
}

export const DEFAULT_LOCAL_DOMAINS = [
  "ratastv.co",
  "kabarmetro.co",
  "teropongpost.id",
  "suaraharian.net",
  "bantenkini.net",
  "tangselpos.id",
  "tangerangnews.com",
  "palapanews.com",
  "kabar6.com",
  "detakbanten.com",
  "satelitnews.com",
  "tangseloke.com",
  "ekbisbanten.com",
  "pelitanews.id",
  "merdekanusantara.com",
  "radarbanten.co.id",
  "bantennews.co.id",
  "tangerangonline.id",
  "tangselxpress.com",
  "bantenraya.co.id",
  "serpongupdate.com",
  "kabartangsel.com",
  "bidiktangsel.com",
  "suryapagi.com",
  "biem.co",
  "satubanten.com",
  "faktabanten.co.id",
  "fixsnews.co.id",
  "bantenraya.com",
  "titikkata.id",
  "inforadar.disway.id",
  "suarainvestor.com",
  "ipol.id",
  "mpnindonesia.com",
  "merahputih.com",
  "indopolitika.com",
  "jurnalpatrolinews.co.id",
  "persepsi.co.id",
  "tribunbanten.com",
  "wartalentera.com",
  "haluanbanten.co.id",
  "beritasatu.com",
  "24jam.co.id",
  "ac.web.id",
  "accountant.or.id",
  "advocate.or.id",
  "alumni.or.id",
  "aspirasiwarga.com",
  "authors.or.id",
  "awdi.or.id",
  "awii.or.id",
  "berteriak.com",
  "bigissue.id",
  "binmas.id",
  "bnn.co.id",
  "books.or.id",
  "brimob.net",
  "broadcast.co.id",
  "buruh.or.id",
  "cpa.or.id",
  "csr.or.id",
  "cuwitan.com",
  "doi.or.id",
  "ekspos.co.id",
  "forkopimda.com",
  "fpii.or.id",
  "frn.co.id",
  "gardabali.com",
  "gatradewata.id",
  "go.web.id",
  "grab.or.id",
  "haluanindonesia.com",
  "hariini.co.id",
  "hipsi.or.id",
  "humas.co.id",
  "indonesiamuda.or.id",
  "indonesiasatu.co.id",
  "indonesiasatu.id",
  "infopublik.co.id",
  "investment.co.id",
  "ipemi.or.id",
  "iwo.or.id",
  "jarnas.co.id",
  "jarnas.or.id",
  "jendelaindonesia.com",
  "jis.co.id",
  "jmn.or.id",
  "journalist.co.id",
  "journalist.id",
  "jurnalbirokrasi.com",
  "jurnalis.id",
  "jurnalis.org",
  "jurnalnasional.co.id",
  "jwi.or.id",
  "kadin.co.id",
  "kampai.id",
  "kim.web.id",
  "klikbeacukai.com",
  "klikbni.com",
  "klikbpn.com",
  "klikbps.com",
  "klikimigrasi.com",
  "klikpln.com",
  "klikpn.com",
  "komandan.or.id",
  "komnas.org",
  "koni.co.id",
  "kumham.com",
  "kwri.or.id",
  "lap.or.id",
  "lawyer.or.id",
  "lecturer.id",
  "lpdp.or.id",
  "mcm.or.id",
  "mediaverifikasi.com",
  "mercubuana.id",
  "moi.or.id",
  "nagori.web.id",
  "networks.co.id",
  "news.or.id",
  "newspaper.co.id",
  "ngo.web.id",
  "nyarios.com",
  "opiniwarga.com",
  "pekon.web.id",
  "pelita.web.id",
  "pemdes.web.id",
  "perisai.or.id",
  "pers.web.id",
  "persit.or.id",
  "phd.or.id",
  "pjni.or.id",
  "pjs.or.id",
  "pjsn.or.id",
  "polda.id",
  "polsek.id",
  "ponpes.or.id",
  "post.web.id",
  "postmedia.id",
  "ppwi.or.id",
  "press.web.id",
  "promedia.co.id",
  "publik.co.id",
  "publikaceh.com",
  "publikbabel.com",
  "publikbali.com",
  "publikbanten.com",
  "publikbengkulu.com",
  "publikgorontalo.com",
  "publikindonesia.com",
  "publikjabar.com",
  "publikjakarta.com",
  "publikjambi.com",
  "publikjateng.com",
  "publikjatim.com",
  "publikjogja.com",
  "publikkalbar.com",
  "publikkalsel.com",
  "publikkaltara.com",
  "publikkalteng.com",
  "publikkaltim.id",
  "publikkepri.com",
  "publiklampung.id",
  "publikmaluku.com",
  "publikmalut.com",
  "publikmerdeka.com",
  "publikntb.com",
  "publikntt.com",
  "publikpapua.com",
  "publikpapuabarat.com",
  "publikpapuaselatan.com",
  "publikpapuatengah.com",
  "publikriau.com",
  "publiksulbar.com",
  "publiksulsel.com",
  "publiksulteng.com",
  "publiksultra.com",
  "publiksulut.com",
  "publiksumbar.com",
  "publiksumsel.com",
  "publiksumut.com",
  "puspen.id",
  "pwii.or.id",
  "redaksisatu.co.id",
  "reporter.co.id",
  "reputasi.or.id",
  "reskrim.id",
  "reuters.co.id",
  "rilisnasional.com",
  "rutan.id",
  "sch.web.id",
  "selarasnews.com",
  "senatorindonesia.com",
  "siberindo.id",
  "sidik.tv",
  "smesco.or.id",
  "smsi.or.id",
  "suaradaerah.co.id",
  "suaraparlemen.com",
  "suarapublik.org",
  "swi.or.id",
  "telisikfakta.com",
  "ummat.or.id",
  "updates.co.id",
  "viral4justice.com",
  "warta.co.id",
  "wartaburuh.com",
  "wartadesa.co.id",
  "wartahaji.com",
  "wartajustisia.com",
  "wartakesehatan.co.id",
  "wartaparlemen.com",
  "wartasosial.com",
  "wartawan.co.id",
  "wartawan.org",
  "wirausaha.co.id",
  "wni.or.id",
  "wongcilik.co.id",
  "xpos.co.id",
  "xpress.co.id",
  "zone.co.id",
];

export const LAND_KEYWORDS = [
  "bpn", "kantah", "kantor pertanahan", "atr/bpn", "atr bpn",
  "sertifikat", "sertipikat", "shgb", "shm", "ptsl", "residu ptsl", "warkah", "roya",
  "mafia tanah", "sengketa tanah", "sengketa lahan", "sengketa rumah", "eksekusi rumah",
  "tanah wakaf", "wakaf tanah", "seto apriyadi", "pelataran", "perintis", "sisgita", "sultantaru",
  "balik nama", "peralihan hak", "pertanahan", "agraria", "pengukuran tanah",
  "buku tanah", "arsip tanah", "sertifikat ganda", "sertipikat ganda",
  "kepala seksi survei dan pemetaan",
  "kepala seksi penetapan hak dan pendaftaran",
  "kepala seksi pengendalian dan penanganan sengketa",
  "kepala seksi penataan dan pemberdayaan",
  "kepala seksi pengadaan tanah dan pengembangan",
];

export const TANGSEL_KEYWORDS = [
  "tangsel", "tangerang selatan", "ciputat", "ciputat timur", "serpong", "serpong utara",
  "pamulang", "pondok aren", "pondok ranji", "jurang mangu", "cirendeu",
  "cempaka putih", "cipayung", "jelupang", "jalupang", "situ rompong",
  "serua", "sarua", "sarua indah", "bukit nusa indah", "benda baru", "pondok benda",
  "rawa buntu", "bxc", "bintaro jaya xchange", "bintaro", "bsd", "bsd city",
  "alam sutera", "graha raya", "pondok cabe", "pondok betung", "pondok kacang",
  "pondok karya", "pondok pucung", "pondok jaya", "pondok jagung", "rempoa",
  "sawah baru", "sawah lama", "ciater", "cilenggang", "lengkong gudang",
  "lengkong wetan", "lengkong karya", "rawa mekar jaya", "pakulonan", "pakujaya",
  "pakualam", "kademangan", "bakti jaya", "parigi baru", "parigi lama", "keranggan",
  "setu tangsel", "muncul tangsel", "jombang tangsel", "pisangan tangsel",
];

export const OUT_OF_SCOPE_MARKERS = [
  "kementerian atr/bpn", "kementerian atr", "sembilan kepala kantor",
  "bpn kota depok", "bpn depok", "bpn batam", "kabupaten tangerang",
  "kota tangerang", "hercules", "grib jaya", "summarecon",
  "lippo village", "karawaci", "banjarnegara", "cilacap", "buaran bambu",
];

export const NEGATIVE_KEYWORDS = [
  "sengketa", "berkas lama", "mandek", "keluhan", "mengeluh", "dikeluhkan",
  "masalah", "dugaan", "diduga", "tumpang tindih", "mafia tanah", "terhambat",
  "gugat", "digugat", "tergugat", "gugatan", "menggugat", "demo", "didemo", "unjuk rasa", "geruduk", "digeruduk",
  "tersangka", "kriminalisasi", "penyerobotan", "maladministrasi", "kejanggalan", "cacat prosedur",
  "pungli", "calo", "percaloan", "setoran", "setor uang", "pungutan", "suap",
  "disorot", "dipertanyakan", "berkedok", "main mata", "kecolongan", "sertifikat ganda", "sertipikat ganda",
  "kecewa", "mengecewakan", "lambat", "antrean", "antri", "antre", "belum terima sertifikat", "belum selesai", "blm selesai", "belom selesai", "tidak selesai", "tunggakan", "residu ptsl",
  "lama banget", "lama bet", "lemot", "ribet", "dipersulit", "persulit", "diputer", "diputar-putar", "oper sana sini", "gagal terus", "susah dihubungi", "ga jelas", "gak jelas", "nggak jelas", "parah", "oknum",
  "belum dimanfaatkan", "tak dimanfaatkan", "pembatalan",
  "korupsi", "kpk", "pungutan liar", "sengkarut", "tertunda", "disoal",
  "sidang", "polemik", "ganti rugi", "diperiksa", "sprindik", "tangkap", "ditahan",
  "buntu", "terasa buntu", "tunda eksekusi", "eksekusi lelang", "desak pn", "ptun", "ulah mafia",
];

export const NEGATIVE_INCIDENT_TITLE_KEYWORDS = [
  "digugat", "tergugat", "gugatan", "gugat", "didemo", "demo", "unjuk rasa", "geruduk", "digeruduk",
  "calo", "percaloan", "pungli", "pungutan liar", "setoran", "setor uang", "pungutan", "suap",
  "korupsi", "tersangka", "diperiksa", "sprindik", "ditahan", "tangkap", "kecolongan", "main mata",
  "kejanggalan", "cacat prosedur", "maladministrasi", "keluhan", "mengeluh", "dikeluhkan", "kecewa", "mengecewakan",
  "berkas lama", "mandek", "lambat", "lama banget", "lama bet", "lemot", "ribet", "dipersulit", "persulit",
  "diputer", "diputar-putar", "oper sana sini", "antri", "blm selesai", "belom selesai", "gagal terus",
  "susah dihubungi", "ga jelas", "gak jelas", "nggak jelas", "parah", "oknum",
  "buntu", "terasa buntu", "terhambat", "langka", "tidak selesai", "tunggakan", "residu ptsl",
  "sengketa", "penyerobotan", "tumpang tindih", "sertifikat ganda", "sertipikat ganda",
  "disoal", "disorot", "dipertanyakan", "sengkarut", "polemik", "mafia tanah",
  "dugaan", "diduga", "pembatalan", "ganti rugi", "tunda eksekusi", "eksekusi lelang",
  "desak pn", "ptun", "ulah mafia", "kriminalisasi",
];

export const POSITIVE_KEYWORDS = [
  "percontohan", "best practice", "rujukan nasional", "berbagi pengalaman", "dilirik", "mulai dilirik",
  "apresiasi", "diapresiasi", "elektronik", "kemudahan", "pelataran",
  "inovasi", "sukses", "tercapai", "antikorupsi", "anti korupsi", "anti-korupsi",
  "anti pungli", "anti-pungli", "antipungli", "bebas pungli", "bebas calo", "bebas korupsi",
  "zero pungli", "zero calo", "tanpa calo", "tanpa perantara", "tak perlu perantara", "tak lagi bergantung perantara", "tidak lagi bergantung perantara",
  "layanan pertanahan mandiri", "layanan mandiri", "pemohon mandiri", "urus tanah sendiri",
  "berantas pungli", "berantas calo", "sikat mafia tanah", "basmi mafia tanah",
  "cegah pungli", "cegah calo", "cegah sengketa", "tuntaskan sengketa", "selesaikan sengketa",
  "berintegritas", "wbbm", "wbk", "perintis", "sisgita", "cepat", "makin cepat", "berjalan efektif",
  "terbantu", "sangat membantu", "ramah", "gercep", "satset", "sat-set", "alhamdulillah selesai", "alhamdulillah beres",
  "makasih min", "terima kasih banyak", "pelayanan bagus", "lancar", "mantap", "keren", "jempolan",
  "kepastian waktu", "pengukuran terjadwal", "sistem fifo", "pangkas", "layanan prioritas",
  "perkuat", "perkuat komitmen", "perlindungan aset", "isbat wakaf", "budaya antikorupsi",
  "raih penghargaan", "penghargaan", "diganjar penghargaan", "anugerah", "juara", "pemenang",
  "keberhasilan", "berhasil", "jadi inspirasi", "percepat sertifikasi", "percepat", "mempercepat", "percepatan",
  "atasi mafia tanah", "berantas mafia tanah", "cegah mafia tanah", "ungkap mafia tanah", "ungkap kasus mafia tanah", "bongkar mafia tanah", "bongkar kasus mafia tanah", "pionir",
  "transparan", "zero tunggakan", "layanan digital", "permudah", "mempermudah", "mudahkan", "memudahkan",
  "makin mudah", "lebih pasti", "semakin pasti",
  "tingkatkan layanan", "tingkatkan kualitas", "tingkatkan ekonomi", "peningkatan layanan", "pelayanan prima", "pelayanan terbaik",
  "lampaui target", "capaian positif", "rampung", "serahkan sertifikat", "serahkan sertipikat",
  "bagikan sertifikat", "bagikan sertipikat", "bagi-bagi sertifikat", "bagi-bagi sertipikat",
  "jemput bola", "siap dukung", "dukung penataan", "tak ada biaya",
  "buka ruang dialog", "sinergi", "bersinergi", "kolaborasi", "luncurkan", "resmikan",
  "sosialisasi", "edukasi", "komitmen",
];

export const POSITIVE_PHRASE_REGEX =
  /\b(?:serahkan|menyerahkan|bagikan|membagikan|bagi-bagi|terima|menerima|terbitkan|menerbitkan|rampungkan|tuntaskan)\s+(?:(?:\d[\d.]*|puluhan|ratusan|ribuan)\s+)?(?:sertifikat|sertipikat|ptsl|wakaf|bmn)\b/i;

export const POSITIVE_MITIGATION_REGEX =
  /\b(?:(?:bebas|anti|zero|tanpa|tak perlu|tidak perlu|tak lagi bergantung|tidak lagi bergantung|jauh dari|hindari|menghindari|cegah|mencegah|pencegahan|berantas|memberantas|pemberantasan|basmi|membasmi|sikat|menyikat|atasi|mengatasi|perangi|memerangi|lawan|melawan|hapus|menghapus|pangkas|memangkas|tuntas|tuntaskan|menuntaskan|selesaikan|menyelesaikan|tidak ada|tak ada|nihil)(?:[\s-]+(?:dari|praktik|adanya|lewat|melalui|pada))?[\s-]+(?:pungli|pungutan liar|calo|percaloan|perantara|mafia tanah|korupsi|suap|sengketa|antrean|berkas lama|tunggakan|residu ptsl|masalah|hambatan)|(?:tidak|tak|gak|ga|nggak|ndak|bukan|tanpa)[\s-]+(?:ribet|lama|lemot|lambat|dipersulit|diputer|oknum|antre|antri|antrean|susah|mengecewakan)|(?:ungkap|mengungkap|pengungkapan|bongkar|membongkar|gulung|menggulung|bekuk|membekuk)(?:[\s-]+(?:kasus|sindikat|jaringan|komplotan|praktik))?[\s-]+(?:mafia tanah|pungli|pungutan liar|calo|percaloan|pemalsuan sertifikat|pemalsuan sertipikat)|(?:workshop|sosialisasi|edukasi|deklarasi|pembinaan|budaya|komitmen)[\s-]+(?:integritas[\s-]+(?:dan[\s-]+)?)?(?:anti[\s-]*korupsi|anti[\s-]*pungli|anti[\s-]*calo)(?:[\s-]+kpk)?)/gi;

export const NEGATED_POSITIVE_REGEX =
  /\b(?:tidak|tak|kurang|belum|blm|belom|bukan|gak|ga|nggak|ndak|susah|sulit|jangan)[\s-]+(?:cepat|makin cepat|mudah|makin mudah|permudah|mempermudah|ramah|lancar|beres|rampung|tuntas|selesai|efektif|transparan|pasti|maksimal|memuaskan|terbantu|bagus|gercep|satset)\b/gi;

export const TANGSEL_SCOPE_REGEX =
  /(^|[^a-z0-9])(tangsel|tangerang selatan|ciputat|serpong|pamulang|pondok aren|pondok ranji|jurang mangu|cirendeu|cempaka putih|cipayung|jelupang|situ rompong|serua|bukit nusa indah|benda baru|pondok benda|rawa buntu|bxc|bintaro jaya xchange)([^a-z0-9]|$)/i;

export const OUT_OF_SCOPE_CRAWLED_REGEX =
  /(hercules|grib jaya|kementerian atr\/bpn|sembilan kepala kantor|bpn kota depok|bpn depok|bpn batam|kabupaten tangerang|kota tangerang(?! selatan)|summarecon|lippo village|karawaci|banjarnegara|cilacap|buaran bambu|kuasai ilmu royalti|mayat pria di ciputat timur|sertifikat halal|sertifikasi halal|halal gratis|sertifikat vaksin|sertifikat laik|sertifikat kompetensi)/i;

export const POSITIVE_OVERRIDE_REGEX =
  /(antikorupsi|anti korupsi|anti-korupsi|anti calo|anti pungli|bebas pungli|zero pungli|tanpa perantara|tak perlu perantara|tak lagi bergantung perantara|tidak lagi bergantung perantara|layanan pertanahan mandiri|layanan mandiri|pemohon mandiri|urus tanah sendiri|atasi mafia tanah|berantas mafia tanah|cegah mafia tanah|sikat mafia tanah|basmi.*mafia tanah|(?:ungkap|mengungkap|pengungkapan|bongkar|membongkar|gulung|menggulung|bekuk|membekuk)(?:[\s-]+(?:kasus|sindikat|jaringan|komplotan|praktik))?[\s-]+(?:mafia tanah|pungli|pungutan liar|calo|percaloan)|diganjar penghargaan|raih penghargaan|penghargaan|best practice|rujukan nasional|berbagi pengalaman|dilirik|kepastian waktu|pengukuran terjadwal|wbbm|wbk|perkuat|perlindungan aset|isbat wakaf|keberhasilan|jadi inspirasi|apresiasi|diapresiasi|permudah|mempermudah|mudahkan|makin mudah|makin cepat|berjalan efektif|lebih pasti|semakin pasti|percepat|mempercepat|tingkatkan layanan|tingkatkan ekonomi|pelayanan prima|inovasi layanan|(?:serahkan|menyerahkan|bagikan|bagi-bagi|terima|menerima|terbitkan)\s+(?:(?:\d[\d.]*|puluhan|ratusan|ribuan)\s+)?(?:sertifikat|sertipikat)|siap dukung|dukungan penuh|sinergi|bersinergi|rampung|tuntas|sukses|berhasil|pemenang|juara|transparan|akuntabel|ptsl|wakaf|jemput bola|layanan prioritas|akhir pekan|pelataran|sertifikat elektronik)/i;

export const NEGATIVE_INCIDENT_REGEX =
  /(digugat|tergugat|gugat|gugatan|didemo|demo|unjuk rasa|geruduk|digeruduk|calo|percaloan|pungli|pungutan liar|setoran|setor uang|pungutan|suap|korupsi|jual-beli|tersangka|diperiksa|sprindik|ditahan|tangkap|kecolongan|main mata|kejanggalan|cacat prosedur|maladministrasi|sengketa|penyerobotan|tumpang tindih|sertifikat ganda|sertipikat ganda|keluhan|dikeluhkan|mengeluh|berkas lama|mandek|tidak selesai|tunggakan|residu ptsl|buntu|terasa buntu|disoal|disorot|dipertanyakan|tunda eksekusi|eksekusi lelang|desak pn|ptun|ganti rugi|terhambat|lambat|kecewa|langka|antrean|mafia tanah|polemik|kriminalisasi)/i;

export function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#160;|&nbsp;/gi, " ")
    .replace(/&#8211;|&ndash;/gi, "-")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8216;|&#8217;/gi, "'")
    .replace(/&#8220;|&#8221;/gi, '"')
    .replace(/&#8230;|&hellip;/gi, "...")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 126
        ? String.fromCharCode(n)
        : n === 8230
          ? "..."
          : n === 8211 || n === 8212
            ? "-"
            : " ";
    });
}

export function decodeHtmlText(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/<ol[\s\S]*?<\/ol>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function hasWordMatch(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => {
    const pattern = new RegExp(
      `(^|[^a-z0-9])${escapeRegex(kw.toLowerCase())}(?:kah|lah|nya|pun)?([^a-z0-9]|$)`,
      "i"
    );
    return pattern.test(text);
  });
}

export function stripPositiveMitigations(text: string): string {
  return text.replace(POSITIVE_MITIGATION_REGEX, " ");
}

export function stripNegatedPositives(text: string): string {
  return text.replace(NEGATED_POSITIVE_REGEX, " ");
}

/** Klasifikasi sentimen judul-dulu serta tingkat keparahan dan rekomendasi tindak lanjut. */
export function classifyArticleSentiment(
  title: string,
  description = ""
): {
  sentiment: SentimentType;
  severity: SeverityType;
  followUpNote?: string;
} {
  const titleLower = title.toLowerCase();
  const fullText = `${titleLower} ${description.toLowerCase()}`;
  const titleForPosCheck = stripNegatedPositives(titleLower);
  const fullTextForPosCheck = stripNegatedPositives(fullText);
  const titleForNegCheck = stripPositiveMitigations(titleLower);
  const fullTextForNegCheck = stripPositiveMitigations(fullText);

  const isPositiveTitle =
    hasWordMatch(titleForPosCheck, POSITIVE_KEYWORDS) ||
    POSITIVE_PHRASE_REGEX.test(titleForPosCheck);
  const isPositiveFull =
    hasWordMatch(fullTextForPosCheck, POSITIVE_KEYWORDS) ||
    POSITIVE_PHRASE_REGEX.test(fullTextForPosCheck);
  const hasNegatedPositiveInTitle = titleForPosCheck !== titleLower;
  const hasNegatedPositiveInFull = fullTextForPosCheck !== fullText;
  const hasNegativeIncidentInTitle =
    hasWordMatch(titleForNegCheck, NEGATIVE_INCIDENT_TITLE_KEYWORDS) ||
    hasNegatedPositiveInTitle;
  const isNegativeTitle =
    hasWordMatch(titleForNegCheck, NEGATIVE_KEYWORDS) || hasNegatedPositiveInTitle;
  const isNegativeFull =
    hasWordMatch(fullTextForNegCheck, NEGATIVE_KEYWORDS) || hasNegatedPositiveInFull;

  if ((isPositiveTitle && !hasNegativeIncidentInTitle) || (isPositiveFull && !isNegativeFull)) {
    return { sentiment: "positif", severity: "none" };
  }

  if (isNegativeTitle || (isNegativeFull && !isPositiveTitle)) {
    if (
      hasWordMatch(fullTextForNegCheck, [
        "demo", "didemo", "unjuk rasa", "geruduk", "digeruduk", "situ rompong",
        "tersangka", "kriminalisasi", "kpk", "korupsi", "sprindik", "eksekusi rumah",
      ])
    ) {
      return {
        sentiment: "negatif",
        severity: "tinggi",
        followUpNote:
          "🚨 ATENSI KRITIS PIMPINAN: Isu unjuk rasa / sengketa lahan / pemeriksaan penegak hukum terkait pertanahan. Siapkan tim mitigasi sengketa, telusuri kronologi warkat/SHGB, dan koordinasikan klarifikasi resmi bersama pimpinan.",
      };
    }
    if (
      hasWordMatch(fullTextForNegCheck, [
        "pungli", "calo", "percaloan", "setoran", "setor uang",
        "pungutan liar", "suap", "berkedok", "kecolongan", "main mata", "sertifikat ganda",
      ])
    ) {
      return {
        sentiment: "negatif",
        severity: "tinggi",
        followUpNote:
          "🚨 ATENSI KRITIS PIMPINAN: Dugaan praktik percaloan / pungutan liar / setoran pengurusan sertifikat. Koordinasikan tim pengawasan internal (Kepatuhan Internal), telusuri keterlibatan oknum atau pihak eksternal, dan siapkan rilis klarifikasi resmi.",
      };
    }
    if (
      hasWordMatch(fullTextForNegCheck, [
        "gugat", "digugat", "tergugat", "gugatan", "menggugat", "pn tangerang",
        "ptun", "mafia tanah", "ulah mafia", "tunda eksekusi", "eksekusi lelang",
        "tumpang tindih", "maladministrasi",
      ])
    ) {
      return {
        sentiment: "negatif",
        severity: "tinggi",
        followUpNote:
          "Atensi Utama Pimpinan: Koordinasi Seksi Pengendalian & Penanganan Sengketa untuk telaah warkat berkas lama dan penyiapan berkas persidangan.",
      };
    }
    if (
      hasWordMatch(fullTextForNegCheck, [
        "berkas lama", "mandek", "belum selesai", "tidak selesai", "tunggakan", "residu ptsl",
        "belum terima sertifikat", "buntu", "terasa buntu",
      ])
    ) {
      return {
        sentiment: "negatif",
        severity: "tinggi",
        followUpNote:
          "Atensi Loket Pelayanan: Lacak nomor berkas pemohon di sistem KKP dan segera hubungi yang bersangkutan dengan update progres.",
      };
    }
    if (
      hasWordMatch(fullTextForNegCheck, [
        "antrean", "ombudsman", "sengketa", "penyerobotan",
        "kejanggalan", "cacat prosedur", "disorot", "dipertanyakan",
      ])
    ) {
      return {
        sentiment: "negatif",
        severity: "sedang",
        followUpNote:
          "Atensi Ketertiban & Pelayanan: Evaluasi prosedur loket pendaftaran harian serta koordinasikan penelaahan aduan masyarakat.",
      };
    }
    return {
      sentiment: "negatif",
      severity: "rendah",
      followUpNote:
        "Atensi Humas & Layanan Informasi: Berikan respons edukatif terkait persyaratan layanan dan pantau perkembangan diskusi warganet.",
    };
  }

  return { sentiment: "netral", severity: "none" };
}

/** Sanitasi & validasi lingkup Tangsel untuk item feed berita (crawled vs manual). */
export function sanitizeNewsFeedItem(item: NewsItem): NewsItem | null {
  if (!isNewsPublishedInAllowedRange(item?.publishedAt || "")) {
    return null;
  }
  const safeUrl = sanitizeExternalHttpUrl(item?.sourceUrl);
  if (!safeUrl) return null;
  if (safeUrl.includes("google.com/search") || safeUrl.includes("youtube.com/results")) {
    return null;
  }

  const cleanTitle = decodeHtmlText(item.title || "");
  const decodedSummary = decodeHtmlText(item.summary || "");
  const cleanSummary =
    decodedSummary && !decodedSummary.startsWith("http") ? decodedSummary : cleanTitle;
  const combined = `${cleanTitle} ${cleanSummary}`.toLowerCase();

  if (item.id.startsWith("crawled-")) {
    const mentionsTangselExplicitly = /(tangsel|tangerang selatan|situ rompong)/i.test(combined);
    if (
      OUT_OF_SCOPE_CRAWLED_REGEX.test(combined) &&
      (!mentionsTangselExplicitly ||
        /hercules|sembilan kepala kantor|mayat pria|ilmu royalti/i.test(combined))
    ) {
      return null;
    }
    if (!TANGSEL_SCOPE_REGEX.test(combined)) {
      return null;
    }
  }

  let sentiment = item.sentiment;
  let severity = item.severity;
  let followUpNote = item.followUpNote;

  const cleanTitleLower = stripPositiveMitigations(cleanTitle.toLowerCase());
  const hasRealNegativeInTitle = NEGATIVE_INCIDENT_REGEX.test(cleanTitleLower);
  const hasRealPositiveInTitle = POSITIVE_OVERRIDE_REGEX.test(cleanTitle.toLowerCase());

  if (
    item.id.startsWith("crawled-") &&
    item.sentimentSource !== "ai" &&
    item.sentimentSource !== "manual"
  ) {
    if (hasRealNegativeInTitle && sentiment === "positif") {
      sentiment = "negatif";
      severity = /(digugat|tergugat|gugat|gugatan|didemo|demo|unjuk rasa|geruduk|digeruduk|calo|pungli|suap|korupsi|tersangka|sengketa|tunda eksekusi|eksekusi lelang|ptun|main mata|kecolongan)/i.test(
        cleanTitleLower
      )
        ? "tinggi"
        : "sedang";
    } else if (
      (sentiment === "negatif" || sentiment === "netral") &&
      hasRealPositiveInTitle &&
      !hasRealNegativeInTitle
    ) {
      sentiment = "positif";
      severity = "none";
      followUpNote = undefined;
    }
  }

  const validOverride = normalizeKaswilOverride(item.kaswilOverride) || undefined;
  const validAiKaswil = normalizeKaswilOverride(item.aiKaswil) || undefined;

  return {
    ...item,
    title: cleanTitle,
    summary: cleanSummary.length > 240 ? cleanSummary.slice(0, 240) + "..." : cleanSummary,
    sourceUrl: safeUrl,
    sentiment,
    severity,
    followUpNote,
    kaswilOverride: validOverride,
    ...(validAiKaswil ? { aiKaswil: validAiKaswil } : {}),
    metrics: item.id.startsWith("crawled-")
      ? { likes: 0, shares: 0, comments: 0 }
      : item.metrics,
  };
}
