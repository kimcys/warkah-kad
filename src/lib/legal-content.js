// Review business identity, vendors, retention and legal wording before publication.
export const LEGAL_UPDATED_LABEL = "7 November 2026";
export const PRIVACY_UPDATED = "15 December 2026";

const sections = [
  ["kami", "Siapa kami", "Who we are",
    "Warkah di Malaysia mengendalikan Warkah Kad untuk pasangan dan tetamu. Untuk pertanyaan, aduan atau permintaan privasi, hubungi kami melalui WhatsApp +60 17-265 5375 dalam Bahasa Melayu atau Inggeris.",
    "Warkah in Malaysia operates Warkah Kad for couples and guests. Contact us on WhatsApp at +60 17-265 5375 in Malay or English with questions, complaints or privacy requests."],
  ["akaun", "Akaun dan keselamatan", "Accounts and security",
    "Kami memerlukan e-mel anda untuk menghantar kod log masuk dan mesej keselamatan. Tanpanya anda tidak boleh mengurus kad. Kami memproses alamat IP, kuki sesi, masa akses, ID akaun dan rekod tindakan untuk mengehadkan penyalahgunaan, menyiasat insiden dan melindungi akaun. Kami tidak menggunakan kuki pengiklanan.",
    "We require your email for sign-in codes and security messages. Without it you cannot manage a card. We process IP addresses, session cookies, access times, account IDs and activity records to limit abuse, investigate incidents and protect accounts. We do not use advertising cookies."],
  ["kad", "Maklumat kad dan orang lain", "Invitation content and other people",
    "Pemilik memberikan nama, tarikh, tempat, alamat dan butiran majlis untuk membina kad. Maklumat pilihan termasuk nombor telefon, gambar, muzik, pautan peta, hadiah dan kod QR DuitNow. Dapatkan kebenaran sebelum berkongsi data orang lain, termasuk kebenaran ibu bapa atau penjaga untuk kanak-kanak. Jangan masukkan maklumat yang anda mahu rahsiakan.",
    "Owners supply names, dates, venue, address and event details to create the invitation. Optional content includes phone numbers, photos, music, map links, gifts and DuitNow QR codes. Obtain permission before sharing other people’s information, including parental or guardian permission for children. Leave out information you want to keep private."],
  ["akses", "Siapa yang boleh melihatnya", "Who can see it",
    "Pemilik dan pentadbir yang diberi kuasa boleh mengakses draf serta rekod tetamu untuk urusan perkhidmatan, bantuan dan keselamatan. Sesiapa yang menerima pautan pratonton atau kad terbitan boleh melihat serta berkongsi kandungannya. Pemilik boleh menarik balik kad. Salinan yang telah disimpan oleh penerima mungkin kekal.",
    "Owners and authorised administrators can access drafts and guest records for service operations, support and security. Anyone with a preview or published invitation link can view and share its content. Owners can withdraw the card. Copies saved by recipients may remain."],
  ["tetamu", "Pilihan tetamu", "Guest choices",
    "Anda boleh melihat kad tanpa menjawab. Untuk RSVP, berikan nama, kehadiran dan bilangan tetamu yang berkenaan supaya penganjur boleh merancang majlis. Pihak keluarga boleh dipilih jika ditawarkan. Untuk menempah hadiah, nama dan pilihan diperlukan. Orang lain melihat jumlah kehadiran dan status hadiah. Jika anda menulis ucapan, nama dan ucapan anda dipaparkan kepada sesiapa yang mempunyai pautan. Kosongkan ruangan ucapan untuk mengelakkannya.",
    "You can view a card without responding. To RSVP, provide your name, attendance and applicable party size so the organiser can plan the event. You can indicate a family side where offered. Reserving a gift requires your name and choice. Other visitors see attendance totals and gift availability. If you add a wish, anyone with the link can see your name and message. Leave the message blank to avoid publication."],
  ["pesanan", "Bayaran, cetakan dan penghantaran", "Payments, printing and delivery",
    "Kami menggunakan e-mel, maklumat pesanan, amaun, rujukan dan status pembayaran untuk mengurus pesanan dan pertikaian. Pesanan tertentu memerlukan nombor WhatsApp, nama penerima atau alamat penghantaran. Tanpa butiran yang diperlukan kami tidak dapat menyiapkan pesanan tersebut. Kami juga memproses maklumat dan fail yang anda berikan untuk bantuan.",
    "We use email, order details, amounts, references and payment status to fulfil orders and handle disputes. Some orders require a WhatsApp number, recipient name or delivery address. Missing required details prevents fulfilment. We also process information and files you provide for support."],
  ["pihak", "Penyedia perkhidmatan dan pemindahan", "Providers and transfers",
    "Cloudflare menyediakan pengehosan, pangkalan data dan storan. Resend menghantar e-mel. CHIP memproses bayaran dalam talian apabila digunakan. WhatsApp, pencetak dan kurier menerima butiran yang diperlukan untuk bantuan atau penghantaran. Google Fonts boleh menerima IP dan sesetengah kad lama menggunakan Firebase. Penyedia mungkin memproses data di luar Malaysia. Kami tidak menjual data anda. Kami boleh mendedahkan maklumat apabila diwajibkan undang-undang.",
    "Cloudflare provides hosting, databases and storage. Resend delivers email. CHIP handles online payments where used. WhatsApp, printers and couriers receive details needed for support or fulfilment. Google Fonts can receive IP addresses and some older cards use Firebase. Providers may process information outside Malaysia. We do not sell your information. We may disclose information where legally required."],
  ["simpan", "Tempoh simpanan", "Retention",
    "Sesi pelanggan bertahan sehingga 30 hari. Kod tamat selepas 10 minit. Pembersihan harian menyasarkan kod yang telah tamat lebih sehari, rekod had penggunaan selepas dua hari, log e-mel kod selepas 30 hari dan log keselamatan selepas 365 hari. Pratonton tamat selepas tujuh hari. Draf tidak berbayar yang tidak aktif selama 90 hari diarkibkan dan kandungannya dipadam.",
    "Customer sessions last up to 30 days. Codes expire after 10 minutes. Daily cleanup targets codes expired for over a day, rate counters after two days, code delivery logs after 30 days and security logs after 365 days. Previews expire after seven days. Unpaid drafts idle for 90 days are archived and their contents removed."],
  ["rekod", "Kad dan rekod tetamu", "Cards and guest records",
    "Kad kekal diterbitkan sehingga ditarik balik. Menarik balik kad tidak memadamkan semua jawapan. Rekod tetamu tiada tarikh luput automatik. Pemilik boleh mengeksport dan memadam rekod individu. Hubungi kami apabila rekod tidak lagi diperlukan. Rekod transaksi dan pertikaian mungkin perlu disimpan untuk tujuan undang-undang dan perakaunan.",
    "Cards remain published until withdrawn. Withdrawal does not erase every response. Guest records have no automatic expiry. Owners can export and remove individual records. Contact us when information is no longer needed. Transaction and dispute records may need to be retained for legal and accounting purposes."],
  ["hak", "Hak dan pilihan anda", "Your rights and choices",
    "Hubungi WhatsApp +60 17-265 5375 dengan pautan kad dan butiran permintaan untuk akses, pembetulan, salinan mudah alih jika berkenaan, pemadaman, mengehadkan pemprosesan atau menarik balik persetujuan. Kami mungkin perlu mengesahkan identiti anda. Jangan hantar kod log masuk. Sesetengah permintaan boleh mengehadkan perkhidmatan. Anda juga boleh menghubungi Jabatan Perlindungan Data Peribadi Malaysia.",
    "Contact WhatsApp +60 17-265 5375 with the card link and request details for access, correction, a portable copy where applicable, deletion, restrictions on processing or withdrawal of consent. We may verify your identity. Never share a sign-in code. Some requests may limit the service. You can also contact Malaysia’s Personal Data Protection Department."]
];
const privacy = (en) => ({
  title: en ? "Privacy Notice" : "Notis Privasi",
  intro: en ? "How Warkah Kad uses your personal data and how to exercise your choices." : "Cara Warkah Kad menggunakan data peribadi anda dan cara membuat pilihan.",
  sections: sections.map(([id, ms, english, bm, text], i) => ({ id, h: `${i + 1}. ${en ? english : ms}`, p: [en ? text : bm] }))
});

export const LEGAL = {
  privacy: privacy(false),
  privacyEn: privacy(true),
  terms: {
    title: "Terma Perkhidmatan",
    intro: "Terma ini terpakai apabila anda menggunakan Warkah Kad. Dengan menggunakan perkhidmatan ini anda bersetuju dengan terma ini dan Notis Privasi kami.",
    sections: [
      { id: "khidmat", h: "1. Perkhidmatan", p: ["Warkah Kad membolehkan anda membina kad kahwin digital: memilih tema, mengisi butiran, melihat pratonton kad anda sendiri, dan menerbitkannya pada satu alamat web yang boleh dikongsi. Ciri bergantung pada pakej yang anda pilih."] },
      { id: "akaun", h: "2. Akaun anda", ul: ["Log masuk menggunakan kod yang dihantar ke e-mel anda. Anda bertanggungjawab ke atas e-mel dan peranti anda.", "Berikan maklumat yang betul.", "Akaun adalah untuk anda sahaja dan tidak boleh dikongsi atau dipindahkan tanpa kebenaran kami."] },
      { id: "kandungan", h: "3. Kandungan anda", ul: ["Anda kekal memiliki kandungan yang anda muat naik dan taip. Anda memberi Warkah kebenaran untuk menyimpan, memprosesnya, membina kad anda, dan memaparkannya di alamat kad anda, hanya bagi menjalankan perkhidmatan ini.", "Anda memastikan anda berhak menggunakan setiap gambar, lagu dan teks yang anda masukkan, dan mendapat kebenaran orang yang disebut atau kelihatan dalam kad anda.", "Jangan memasukkan kandungan yang menyalahi undang-undang, mengelirukan, menyinggung atau menyalahgunakan hak orang lain. Kami boleh mengalih keluar kandungan atau kad yang melanggar terma ini."] },
      { id: "terbit", h: "4. Pratonton dan menerbitkan", ul: ["Anda mesti melihat pratonton kad anda sendiri sebelum menerbitkannya. Menerbitkan membuat kad boleh dilihat oleh sesiapa yang mempunyai pautannya.", "Anda boleh menarik balik kad pada bila-bila masa. Selepas itu alamatnya tidak lagi menunjukkan kad dan failnya dipadam.", "Anda boleh mengubah kad yang diterbitkan dan menerbitkannya semula; alamat kad kekal sama. Alamat tidak boleh diubah selepas diterbitkan."] },
      { id: "harga", h: "5. Pakej dan bayaran", ul: ["Membina dan melihat pratonton tidak dikenakan bayaran. Bayaran dikenakan untuk menerbitkan, mengikut pakej yang anda pilih.", "Buat masa ini bayaran dibuat melalui WhatsApp dan pindahan bank. Kami mengaktifkan kad anda selepas bayaran diterima.", "Harga dimaklumkan oleh kami sebelum anda membayar."] },
      { id: "bayar", h: "6. Bayaran balik", p: ["Jika ada masalah dengan pesanan anda, hubungi kami. Kami menilai setiap permintaan bayaran balik secara adil mengikut keadaan, termasuk sama ada kad telah diterbitkan."] },
      { id: "guna", h: "7. Penggunaan yang dibenarkan", p: ["Jangan mengganggu atau cuba merosakkan perkhidmatan, mengakses data orang lain, menggunakan perkhidmatan secara automatik atau berlebihan, atau menyalahgunakan alamat dan pautan. Kami boleh mengehadkan atau menggantung akses yang menyalahgunakan perkhidmatan."] },
      { id: "sedia", h: "8. Ketersediaan", p: ["Kami berusaha agar perkhidmatan berjalan dengan baik, tetapi ia disediakan sebagaimana adanya dan tanpa jaminan tiada gangguan atau ralat. Ciri boleh diubah atau ditambah. Simpan salinan gambar dan teks asal anda sendiri."] },
      { id: "liabiliti", h: "9. Had liabiliti", p: ["Setakat yang dibenarkan oleh undang-undang, Warkah tidak bertanggungjawab atas kerugian tidak langsung atau berbangkit. Jumlah tanggungjawab kami berkaitan sesuatu kad tidak melebihi jumlah yang anda bayar untuk kad itu."] },
      { id: "tamat", h: "10. Penamatan", p: ["Anda boleh berhenti menggunakan perkhidmatan pada bila-bila masa dan meminta akaun dipadam. Kami boleh menggantung atau menamatkan akses jika terma ini dilanggar."] },
      { id: "undang", h: "11. Undang-undang", p: ["Terma ini ditadbir oleh undang-undang Malaysia dan mahkamah Malaysia mempunyai bidang kuasa."] },
      { id: "ubah", h: "12. Perubahan dan hubungi kami", p: ["Kami boleh mengemas kini terma ini; tarikh terkini ditunjukkan di atas dan penggunaan berterusan bermaksud anda bersetuju. Hubungi kami di WhatsApp 017-265 5375."] }
    ]
  }
};
