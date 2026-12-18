// Warkah Kad's Panduan & alat: two tools and three guides, in Bahasa Malaysia and English (layout and tools: src/lib/guides-kit.js).
// General advice only: no figures we cannot stand behind, and every Warkah feature named here is one the builder has today.
// Adding a page: add it here, then to the build's prerender list (package.json), the Worker's PRERENDERED (api/src/routes/site-pages.ts)
// and public/sitemap.xml.
import { AYAT_OPTIONS } from "@warkah/card-kit";
import { h } from "./dom.js";
import { lang } from "./guides-kit.js";

const CARD = { href: "/#koleksi" };
const ctaCard = {
  ms: { ...CARD, title: "Bina kad anda, percuma", text: "Pilih rekaan, isi butiran dan lihat pratonton. Bayar hanya apabila anda sedia untuk menerbitkan.", label: "Pilih rekaan" },
  en: { ...CARD, title: "Build your card for free", text: "Pick a design, fill in the details and preview it. Pay only when you are ready to publish.", label: "Pick a design" }
};

/** The Quran verses the builder offers, with their meaning in the language on screen (from the card kit, so they never drift). */
const ayatList = () => h("ul", { class: "gd-ayat" }, ...AYAT_OPTIONS.map((a) => h("li", {}, h("strong", {}, `${a.surah} (${a.ref})`), h("br"), lang() === "en" ? a.en : a.ms)));

export const GUIDES = [
  {
    slug: "perancang-tarikh-jemputan", pic: "/brand/guides/calendar.webp", tool: "timeline",
    ms: {
      title: "Perancang tarikh jemputan",
      short: "Masukkan tarikh majlis. Dapatkan tarikh untuk simpan tarikh, hantar kad, ingatkan tetamu dan tutup RSVP.",
      description: "Alat percuma: masukkan tarikh majlis kahwin dan dapatkan tarikh untuk hantar 'simpan tarikh', kad jemputan, peringatan RSVP dan ucapan terima kasih.",
      lead: "Masukkan tarikh majlis anda. Kami kira tarikh untuk setiap langkah jemputan, dari makluman awal hingga ucapan terima kasih.",
      sections: [
        { h: "Cara menggunakan senarai ini", b: [
          ["p", "Setiap tarikh ialah cadangan, dikira ke belakang dari hari majlis. Langkah yang sudah lepas dipaparkan pudar, supaya anda tahu apa yang perlu dikejar dahulu."],
          ["ul", ["Salin senarai dan simpan dalam nota telefon, atau kongsi dengan pasangan dan keluarga.", "Jika majlis anda kurang enam minggu lagi, hantar jemputan secepat mungkin dan nyatakan tarikh tutup RSVP dengan jelas.", "Tanya katering bila mereka perlukan jumlah akhir tetamu. Tarikh tutup RSVP patut beberapa hari lebih awal."]],
          ["go", "Baca: Bila patut hantar kad kahwin?", "/panduan/bila-hantar-kad-kahwin"]
        ] }
      ],
      cta: ctaCard.ms
    },
    en: {
      title: "Invitation timeline planner",
      short: "Enter your wedding date. Get the dates to save the date, send the card, remind guests and close RSVP.",
      description: "Free tool: enter your wedding date and get the dates to send a save-the-date, the invitation, RSVP reminders and a thank-you.",
      lead: "Enter your wedding date. We work out a date for each invitation step, from the first heads-up to the thank-you.",
      sections: [
        { h: "How to use this list", b: [
          ["p", "Every date is a suggestion, counted back from the wedding day. Steps that have already passed are faded, so you can see what to catch up on first."],
          ["ul", ["Copy the list into your phone's notes, or share it with your partner and family.", "If the wedding is less than six weeks away, send the invitation as soon as you can, with a clear RSVP deadline.", "Ask your caterer when they need the final headcount. Close RSVP a few days before that."]],
          ["go", "Read: When to send wedding invitations", "/panduan/bila-hantar-kad-kahwin"]
        ] }
      ],
      cta: ctaCard.en
    }
  },
  {
    slug: "mesej-jemputan-whatsapp", pic: "/brand/guides/phone-card.webp", tool: "whatsapp",
    ms: {
      title: "Penulis mesej jemputan WhatsApp",
      short: "Pilih nada, isi nama dan tarikh. Salin mesej jemputan yang siap, bersama pautan kad anda.",
      description: "Alat percuma: tulis mesej jemputan kahwin untuk WhatsApp dalam nada rasmi, santai atau dengan doa, dalam BM atau Inggeris. Salin atau buka terus di WhatsApp.",
      lead: "Pilih nada, isi butiran majlis dan salin mesej yang siap. Pautan kad diletakkan di baris tersendiri supaya WhatsApp memaparkan gambar kad anda.",
      sections: [
        { h: "Supaya mesej anda dibaca", b: [
          ["ul", ["Tambah nama penerima untuk keluarga dan kawan rapat. Mesej yang menyebut nama terasa seperti jemputan, bukan iklan.", "Untuk orang tua-tua yang dihormati, telefon dahulu dan hantar mesej selepas itu.", "Hantar dalam kumpulan kecil sepanjang hari, bukan semua sekali gus pada waktu malam."]],
          ["tip", "Butang 'Buka di WhatsApp' membuka WhatsApp dengan mesej ini. Anda masih memilih penerima dan menekan hantar sendiri."],
          ["go", "Baca: Cara kongsi kad digital di WhatsApp", "/panduan/kongsi-kad-digital-whatsapp"]
        ] }
      ],
      cta: ctaCard.ms
    },
    en: {
      title: "WhatsApp invitation writer",
      short: "Pick a tone, fill in names and the date. Copy a ready invitation message with your card link.",
      description: "Free tool: write a wedding invitation message for WhatsApp in a formal, casual or prayerful tone, in BM or English. Copy it or open it in WhatsApp.",
      lead: "Pick a tone, fill in the event details and copy the finished message. The card link sits on its own line so WhatsApp shows your card's picture.",
      sections: [
        { h: "So your message gets read", b: [
          ["ul", ["Add the person's name for family and close friends. A message that uses their name reads as an invitation, not an advert.", "For respected elders, call first and send the message after.", "Send in small batches through the day, not all at once late at night."]],
          ["tip", "'Open in WhatsApp' opens WhatsApp with this message. You still choose who gets it and press send yourself."],
          ["go", "Read: How to share a digital card on WhatsApp", "/panduan/kongsi-kad-digital-whatsapp"]
        ] }
      ],
      cta: ctaCard.en
    }
  },
  {
    slug: "bila-hantar-kad-kahwin", pic: "/brand/guides/rsvp.webp",
    ms: {
      title: "Bila patut hantar kad kahwin? Garis masa 3 bulan",
      short: "Dari 'simpan tarikh' hingga ucapan terima kasih: bila setiap langkah jemputan patut dibuat.",
      description: "Bila patut hantar kad kahwin? Garis masa ringkas: simpan tarikh 3 bulan awal, kad jemputan 6 hingga 8 minggu, tutup RSVP ikut tarikh akhir katering.",
      lead: "Terlalu awal, tetamu terlupa. Terlalu lewat, mereka sudah ada rancangan lain. Ini garis masa ringkas untuk kad kahwin, digital atau bercetak.",
      sections: [
        { h: "Ringkasnya", b: [
          ["ol", ["Sekitar 3 bulan sebelum: makluman 'simpan tarikh' untuk keluarga dan tetamu dari jauh.", "6 hingga 8 minggu sebelum: hantar kad jemputan.", "3 minggu sebelum: ingatkan tetamu yang belum menjawab RSVP.", "2 minggu sebelum (atau ikut katering): tutup RSVP dan sahkan jumlah.", "Seminggu sebelum: kongsi semula lokasi dan atur cara.", "Sehari sebelum: peringatan ringkas.", "Selepas majlis: ucapan terima kasih."]],
          ["go", "Kira tarikh untuk majlis anda", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "Kenapa 6 hingga 8 minggu?", b: [
          ["p", "Tetamu perlukan masa untuk memohon cuti, mengatur perjalanan balik kampung dan menyusun hujung minggu mereka. Lebih awal daripada dua bulan, jemputan mudah tenggelam dalam mesej lain. Lebih lewat daripada sebulan, ramai yang sudah ada rancangan."],
          ["p", "Jika majlis jatuh pada cuti sekolah atau musim perayaan, ketika banyak majlis berlangsung pada hujung minggu yang sama, hantar lebih awal dalam julat itu."]
        ] },
        { h: "Simpan tarikh: untuk siapa?", b: [
          ["p", "Makluman 'simpan tarikh' tidak perlu kad penuh. Satu mesej pendek dengan tarikh dan bandar sudah cukup. Hantar kepada keluarga terdekat, kawan rapat dan sesiapa yang perlu menaiki kapal terbang atau memohon cuti panjang."]
        ] },
        { h: "Tarikh tutup RSVP ikut katering", b: [
          ["p", "Tanya katering dan dewan bila mereka perlukan jumlah akhir tetamu. Tetapkan tarikh tutup RSVP beberapa hari sebelum tarikh itu, supaya anda sempat menghubungi yang belum menjawab."],
          ["tip", "Dengan Warkah Kad, setiap jawapan masuk ke Papan RSVP mengikut pihak pengantin lelaki atau perempuan. Anda boleh muat turun senarai tetamu (CSV) untuk katering."]
        ] },
        { h: "Kad bercetak perlukan masa lebih", b: [
          ["p", "Kad digital boleh dihantar pada hari yang sama anda menerbitkannya. Kad bercetak perlukan masa untuk semakan draf, cetakan dan penghantaran, jadi mulakan lebih awal jika anda mahu kedua-duanya."]
        ] }
      ],
      cta: ctaCard.ms
    },
    en: {
      title: "When to send wedding invitations: a 3-month timeline",
      short: "From the save-the-date to the thank-you: when each invitation step should happen.",
      description: "When should you send wedding invitations? A short timeline: save the date about 3 months ahead, invitations 6 to 8 weeks before, close RSVP by your caterer's deadline.",
      lead: "Too early and guests forget. Too late and they already have plans. A simple timeline for wedding invitations, digital or printed.",
      sections: [
        { h: "In short", b: [
          ["ol", ["About 3 months before: a save-the-date for family and guests from far away.", "6 to 8 weeks before: send the invitation.", "3 weeks before: remind guests who have not replied.", "2 weeks before (or your caterer's deadline): close RSVP and confirm numbers.", "A week before: share the location and programme again.", "The day before: a short reminder.", "After the wedding: a thank-you."]],
          ["go", "Work out the dates for your wedding", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "Why 6 to 8 weeks?", b: [
          ["p", "Guests need time to book leave, arrange the trip back to their hometown and plan their weekends. Earlier than two months, the invitation gets buried under other messages. Later than a month, many already have plans."],
          ["p", "If the wedding falls in the school holidays or a festive season, when many weddings share the same weekends, send at the earlier end of that range."]
        ] },
        { h: "Save the date: who for?", b: [
          ["p", "A save-the-date does not need a full card. A short message with the date and the town is enough. Send it to close family, close friends and anyone who needs to fly in or take a long leave."]
        ] },
        { h: "Set the RSVP deadline by your caterer", b: [
          ["p", "Ask your caterer and venue when they need the final headcount. Close RSVP a few days before that, so you have time to follow up with anyone who has not replied."],
          ["tip", "With Warkah Kad, every reply lands on your RSVP board, split by the groom's and the bride's side. You can download the guest list (CSV) for your caterer."]
        ] },
        { h: "Printed cards need more time", b: [
          ["p", "A digital card can go out the same day you publish it. Printed cards need time for checking the draft, printing and delivery, so start earlier if you want both."]
        ] }
      ],
      cta: ctaCard.en
    }
  },
  {
    slug: "contoh-ayat-kad-kahwin", pic: "/brand/guides/wedding-card.webp",
    ms: {
      title: "Contoh ayat kad kahwin: rasmi, santai dan ayat Al-Quran",
      short: "Susunan kad kahwin Melayu, ayat jemputan yang boleh disalin, dan ayat Al-Quran yang biasa digunakan.",
      description: "Contoh ayat kad kahwin Melayu yang boleh disalin: ayat jemputan rasmi daripada ibu bapa, ayat santai daripada pengantin, ayat penutup dan ayat Al-Quran yang biasa digunakan.",
      lead: "Contoh ayat yang boleh anda salin dan ubah: jemputan rasmi daripada ibu bapa, jemputan santai daripada pengantin, ayat penutup dan ayat Al-Quran.",
      sections: [
        { h: "Susunan biasa kad kahwin", b: [
          ["ol", ["Pembuka: Bismillah, salam atau ayat Al-Quran.", "Ayat jemputan, biasanya daripada ibu bapa sebagai tuan rumah.", "Nama pengantin.", "Tarikh (dengan hari), masa dan tempat.", "Atur cara majlis.", "RSVP, lokasi dan nombor untuk dihubungi.", "Ayat penutup atau doa."]]
        ] },
        { h: "Ayat jemputan rasmi (daripada ibu bapa)", b: [
          ["tpl", "Assalamualaikum warahmatullahi wabarakatuh.\nDengan segala hormatnya, kami [nama bapa] dan [nama ibu] menjemput Dato' / Datin / Tuan / Puan / Encik / Cik seisi keluarga ke Majlis Perkahwinan puteri kami, [nama pengantin perempuan], dengan pasangannya, [nama pengantin lelaki].", "Untuk anak perempuan"],
          ["tpl", "Dengan penuh kesyukuran ke hadrat Ilahi, kami sekeluarga dengan segala hormatnya mempersilakan Dato' / Datin / Tuan / Puan / Encik / Cik ke Majlis Walimatulurus putera kami, [nama pengantin lelaki], dengan pasangannya, [nama pengantin perempuan].", "Untuk anak lelaki"]
        ] },
        { h: "Ayat jemputan santai (daripada pengantin)", b: [
          ["tpl", "Dengan penuh rasa syukur, kami ingin menjemput anda meraikan hari bahagia kami. Kehadiran anda amat bermakna buat kami berdua.", "Lembut dan sopan"],
          ["tpl", "Kami nak kahwin! Jemput datang makan, bergambar dan meraikan bersama kami. Tak lengkap majlis tanpa anda.", "Untuk kawan-kawan"]
        ] },
        { h: "Ayat penutup", b: [
          ["tpl", "Kehadiran dan doa restu Dato' / Datin / Tuan / Puan / Encik / Cik amatlah kami hargai dan didahului dengan ucapan terima kasih.", "Rasmi"],
          ["tpl", "Semoga kehadiran anda menyerikan lagi majlis kami. Moga Allah memberkati perjalanan anda.", "Dengan doa"]
        ] },
        { h: "Ayat Al-Quran yang biasa digunakan", b: [
          ["p", "Ayat-ayat ini tersedia dalam pembina Warkah Kad, bersama terjemahannya. Pilih satu sahaja supaya kad tidak terlalu padat."],
          ["node", ayatList],
          ["tip", "Jika anda mencetak tulisan Arab sendiri, semak dahulu dengan mushaf atau guru agama sebelum mencetak."]
        ] },
        { h: "Semak sebelum menerbitkan", b: [
          ["ul", ["Ejaan nama dan gelaran (Dato', Datin, Haji, Hajah) dengan keluarga.", "Masa dengan jelas: 11.00 pagi hingga 4.00 petang, bukan 11-4.", "Tarikh penuh dengan hari: Sabtu, 14 Jun 2027.", "Alamat penuh dan pautan peta yang betul.", "Nombor telefon untuk dihubungi, dengan izin pemiliknya."]]
        ] }
      ],
      cta: ctaCard.ms
    },
    en: {
      title: "Wedding invitation wording: formal, casual and Quran verses",
      short: "How a Malay wedding card is laid out, invitation lines to copy, and the Quran verses most often used.",
      description: "Wedding invitation wording to copy: a formal invitation from the parents, a casual one from the couple, closing lines and the Quran verses most often used on Malay wedding cards.",
      lead: "Lines you can copy and adapt: a formal invitation from the parents, a casual one from the couple, closing lines and Quran verses.",
      sections: [
        { h: "How a wedding card is usually laid out", b: [
          ["ol", ["An opening: Bismillah, a greeting or a Quran verse.", "The invitation, usually from the parents as hosts.", "The couple's names.", "The date (with the day), time and venue.", "The programme.", "RSVP, location and a number to call.", "A closing line or prayer."]]
        ] },
        { h: "Formal invitation (from the parents)", b: [
          ["tpl", "Assalamualaikum warahmatullahi wabarakatuh.\nMr [father's name] and Mrs [mother's name] request the pleasure of your company at the wedding of their daughter, [bride's name], to [groom's name].", "For a daughter"],
          ["tpl", "With gratitude to Allah, our family warmly invites you to the wedding reception of our son, [groom's name], and his bride, [bride's name].", "For a son"]
        ] },
        { h: "Casual invitation (from the couple)", b: [
          ["tpl", "With grateful hearts, we invite you to celebrate our wedding day with us. Having you there would mean so much to us both.", "Warm and polite"],
          ["tpl", "We're getting married! Come eat, take photos and celebrate with us. It won't be the same without you.", "For friends"]
        ] },
        { h: "Closing lines", b: [
          ["tpl", "Your presence and blessings would be deeply appreciated. Thank you in advance.", "Formal"],
          ["tpl", "We hope you can join us on our special day. May Allah ease your journey.", "With a prayer"]
        ] },
        { h: "Quran verses most often used", b: [
          ["p", "These verses are in the Warkah Kad builder, with their translation. Choose just one so the card does not feel crowded."],
          ["node", ayatList],
          ["tip", "If you print the Arabic yourself, check it against a mushaf or with a religious teacher before printing."]
        ] },
        { h: "Check before you publish", b: [
          ["ul", ["Names and titles (Dato', Datin, Haji, Hajah) with your family.", "Clear times: 11.00 am to 4.00 pm, not 11-4.", "The full date with the day: Saturday, 14 June 2027.", "The full address and the right map link.", "Contact numbers, with their owners' permission."]]
        ] }
      ],
      cta: ctaCard.en
    }
  },
  {
    slug: "kongsi-kad-digital-whatsapp", pic: "/brand/guides/envelope.webp",
    ms: {
      title: "Cara kongsi kad kahwin digital di WhatsApp tanpa rasa spam",
      short: "Siapa dahulu, bila hantar, apa yang ditulis dan cara mengingatkan tetamu dengan sopan.",
      description: "Cara kongsi kad kahwin digital di WhatsApp dengan sopan: hantar secara peribadi, letak pautan di baris sendiri, pilih masa yang sesuai dan ingatkan tetamu yang belum RSVP sahaja.",
      lead: "Kad digital memudahkan jemputan, tetapi cara menghantarnya tetap penting. Beberapa adab kecil membuat jemputan anda terasa peribadi, bukan seperti mesej berantai.",
      sections: [
        { h: "1. Peribadi dahulu, kumpulan kemudian", b: [
          ["p", "Keluarga terdekat, orang tua-tua dan kawan rapat patut menerima jemputan secara peribadi, dengan nama mereka. Untuk orang tua yang dihormati, telefon dahulu dan hantar pautan selepas itu."],
          ["p", "Untuk kenalan yang lebih ramai, gunakan senarai siaran (broadcast) WhatsApp: setiap orang menerimanya seperti mesej peribadi. Senarai siaran hanya sampai kepada orang yang menyimpan nombor anda. Elakkan memasukkan ramai orang ke dalam kumpulan baharu semata-mata untuk jemputan."]
        ] },
        { h: "2. Mesej pendek, pautan di baris sendiri", b: [
          ["p", "Tulis dua atau tiga baris: siapa yang berkahwin, bila dan di mana. Letakkan pautan kad di baris tersendiri, di hujung mesej. WhatsApp akan memaparkan gambar dan tajuk kad, dan tetamu tahu terus apa yang perlu ditekan."],
          ["tip", "Setiap kad Warkah ada gambar kongsi yang sepadan dengan rekaannya, atau gambar anda sendiri, jadi pautannya kelihatan kemas di WhatsApp."],
          ["go", "Tulis mesej jemputan anda", "/panduan/mesej-jemputan-whatsapp"]
        ] },
        { h: "3. Pilih masa yang sesuai", b: [
          ["ul", ["Hantar pada waktu siang atau awal petang, bukan lewat malam.", "Hantar dalam kumpulan kecil supaya anda sempat membalas soalan.", "Ikut garis masa: kad jemputan 6 hingga 8 minggu sebelum majlis."]],
          ["go", "Kira tarikh untuk majlis anda", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "4. Ingatkan dengan sopan, sekali sahaja", b: [
          ["p", "Semak siapa yang belum menjawab di Papan RSVP, dan hantar satu peringatan ringkas kepada mereka sahaja, sekitar tiga minggu sebelum majlis. Seminggu sebelum, kongsi semula lokasi dan atur cara kepada yang hadir."]
        ] },
        { h: "5. Jangan lupa yang tidak menggunakan telefon pintar", b: [
          ["p", "Sesetengah tetamu lebih selesa dengan kad bercetak. Warkah boleh sediakan e-kad PDF atau kad fizikal A6 untuk mereka, dengan rekaan yang sama."]
        ] }
      ],
      cta: ctaCard.ms
    },
    en: {
      title: "How to share a digital wedding card on WhatsApp without it feeling like spam",
      short: "Who first, when to send, what to write and how to remind guests politely.",
      description: "How to share a digital wedding card on WhatsApp politely: send personally, put the link on its own line, pick a good time and remind only the guests who have not replied.",
      lead: "A digital card makes inviting easier, but how you send it still matters. A few small courtesies make your invitation feel personal, not like a forwarded chain message.",
      sections: [
        { h: "1. Personal first, groups later", b: [
          ["p", "Close family, elders and close friends should get the invitation personally, with their name. For respected elders, call first and send the link after."],
          ["p", "For a wider circle, use a WhatsApp broadcast list: each person receives it like a private message. Broadcasts only reach people who have saved your number. Avoid adding lots of people to a new group just for the invitation."]
        ] },
        { h: "2. A short message, the link on its own line", b: [
          ["p", "Write two or three lines: who is getting married, when and where. Put the card link on its own line at the end. WhatsApp shows the card's picture and title, and guests know exactly what to tap."],
          ["tip", "Every Warkah card has a share picture that matches its design, or your own photo, so the link looks neat in WhatsApp."],
          ["go", "Write your invitation message", "/panduan/mesej-jemputan-whatsapp"]
        ] },
        { h: "3. Pick a good time", b: [
          ["ul", ["Send during the day or early evening, not late at night.", "Send in small batches so you can answer questions.", "Follow a timeline: the invitation 6 to 8 weeks before the wedding."]],
          ["go", "Work out the dates for your wedding", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "4. Remind politely, once", b: [
          ["p", "Check who has not replied on your RSVP board, and send one short reminder to them only, about three weeks before. A week before, share the location and programme again with those who are coming."]
        ] },
        { h: "5. Remember guests without smartphones", b: [
          ["p", "Some guests prefer a printed card. Warkah can prepare a PDF e-card or printed A6 cards for them, in the same design."]
        ] }
      ],
      cta: ctaCard.en
    }
  }
];

/** The four shown on the home page: the two tools, then the two guides most people look for. */
export const HOME_GUIDES = ["perancang-tarikh-jemputan", "mesej-jemputan-whatsapp", "bila-hantar-kad-kahwin", "contoh-ayat-kad-kahwin"];
export const MASCOT = { still: "/brand/mascot/dovi-membaca.webp", moving: "/brand/mascot/dovi-membaca-anim.webp" };
