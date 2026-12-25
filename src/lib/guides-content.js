// Warkah Kad's Panduan & alat: two tools and three guides, in Bahasa Malaysia, English, Simplified Chinese and Tamil (layout and tools:
// src/lib/guides-kit.js). The Malay is the source; the zh and ta follow the English, checked against the Malay, written for Malaysian
// Chinese and Tamil readers. A block left out falls back to English (inLang in guides-kit.js).
// General advice only: no figures we cannot stand behind, and every Warkah feature named here is one the builder has today.
// Adding a page: add it here, then to the build's prerender list (package.json), the Worker's PRERENDERED (api/src/routes/site-pages.ts)
// and public/sitemap.xml.
import { AYAT_OPTIONS } from "@warkah/card-kit";
import { h } from "./dom.js";
import { lang } from "./guides-kit.js";

const CARD = { href: "/#koleksi" };
const ctaCard = {
  ms: { ...CARD, title: "Bina kad anda, percuma", text: "Pilih rekaan, isi butiran dan lihat pratonton. Bayar hanya apabila anda sedia untuk menerbitkan.", label: "Pilih rekaan" },
  en: { ...CARD, title: "Build your card for free", text: "Pick a design, fill in the details and preview it. Pay only when you are ready to publish.", label: "Pick a design" },
  zh: { ...CARD, title: "免费制作您的请柬", text: "选择设计，填写详情并预览。准备发布时才付款。", label: "选择设计" },
  ta: { ...CARD, title: "உங்கள் அழைப்பிதழை இலவசமாக உருவாக்குங்கள்", text: "ஒரு வடிவமைப்பைத் தேர்ந்தெடுத்து, விவரங்களை நிரப்பி, முன்னோட்டம் பாருங்கள். வெளியிடத் தயாரானதும் மட்டுமே பணம் செலுத்துங்கள்.", label: "வடிவமைப்பைத் தேர்ந்தெடுங்கள்" }
};

/**
 * The Quran verses the builder offers, with their meaning in the language on screen (from the card kit, so they never drift). The kit
 * has the meanings in Malay and English only: in Chinese and Tamil the English is shown (the guide's text says so), rather than a
 * translation of the Quran's meaning made here, which is not ours to write.
 */
const ayatList = () => h("ul", { class: "gd-ayat" }, ...AYAT_OPTIONS.map((a) => h("li", {}, h("strong", {}, `${a.surah} (${a.ref})`), h("br"), (lang() === "ms" ? a.ms : a[lang()] || a.en))));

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
    },
    zh: {
      title: "请柬时间规划器",
      short: "输入婚礼日期，即可知道何时发预留日期通知、发请柬、提醒宾客和截止 RSVP。",
      description: "免费工具：输入婚礼日期，即可得出发送“预留日期”通知、请柬、RSVP 提醒和致谢讯息的日期。",
      lead: "输入您的婚礼日期，我们会为邀请的每一步算出日期，从最初的通知到最后的致谢。",
      sections: [
        { h: "如何使用这份清单", b: [
          ["p", "每个日期都是建议，从婚礼当天往回推算。已经过去的步骤会变淡显示，让您一眼看出要先补上哪些。"],
          ["ul", ["把清单复制到手机备忘录，或分享给另一半和家人。", "如果婚礼已不到六周，请尽快发出请柬，并清楚注明 RSVP 截止日期。", "问清楚酒席或餐饮商何时需要最终人数，再提前几天截止 RSVP。"]],
          ["go", "阅读：请柬应该什么时候发？", "/panduan/bila-hantar-kad-kahwin"]
        ] }
      ],
      cta: ctaCard.zh
    },
    ta: {
      title: "அழைப்பிதழ் தேதித் திட்டமிடல் கருவி",
      short: "திருமணத் தேதியை உள்ளிடுங்கள். தேதியை ஒதுக்கும் அறிவிப்பு, அழைப்பிதழ் அனுப்புதல், நினைவூட்டல், RSVP முடிவு ஆகியவற்றுக்கான தேதிகளைப் பெறுங்கள்.",
      description: "இலவசக் கருவி: உங்கள் திருமணத் தேதியை உள்ளிட்டு, 'தேதியை ஒதுக்குங்கள்' அறிவிப்பு, அழைப்பிதழ், RSVP நினைவூட்டல்கள், நன்றிச் செய்தி ஆகியவற்றை அனுப்ப வேண்டிய தேதிகளைப் பெறுங்கள்.",
      lead: "உங்கள் திருமணத் தேதியை உள்ளிடுங்கள். முதல் அறிவிப்பு முதல் நன்றி கூறுவது வரை, அழைப்பின் ஒவ்வொரு படிக்கும் தேதியைக் கணக்கிட்டுத் தருகிறோம்.",
      sections: [
        { h: "இந்தப் பட்டியலைப் பயன்படுத்துவது எப்படி", b: [
          ["p", "ஒவ்வொரு தேதியும் ஒரு பரிந்துரை, திருமண நாளிலிருந்து பின்னோக்கிக் கணக்கிடப்பட்டது. ஏற்கெனவே கடந்துவிட்ட படிகள் மங்கலாகக் காட்டப்படும், எனவே முதலில் எதைச் செய்து முடிக்க வேண்டும் என்று தெரிந்துகொள்ளலாம்."],
          ["ul", ["பட்டியலை நகலெடுத்து உங்கள் கைபேசிக் குறிப்புகளில் சேமியுங்கள், அல்லது துணையுடனும் குடும்பத்துடனும் பகிருங்கள்.", "திருமணத்துக்கு ஆறு வாரங்களுக்கும் குறைவாக இருந்தால், அழைப்பிதழை விரைவில் அனுப்பி, RSVP கடைசி தேதியைத் தெளிவாகக் குறிப்பிடுங்கள்.", "இறுதி விருந்தினர் எண்ணிக்கை எப்போது தேவை என்று உணவு வழங்குநரிடம் கேளுங்கள். அதற்குச் சில நாட்கள் முன்பே RSVP-ஐ முடித்துவிடுங்கள்."]],
          ["go", "படியுங்கள்: திருமண அழைப்பிதழை எப்போது அனுப்ப வேண்டும்?", "/panduan/bila-hantar-kad-kahwin"]
        ] }
      ],
      cta: ctaCard.ta
    }
  },
  {
    slug: "mesej-jemputan-whatsapp", pic: "/brand/guides/phone-card.webp", tool: "whatsapp",
    ms: {
      title: "Penulis mesej jemputan WhatsApp",
      short: "Pilih nada, isi nama dan tarikh. Salin mesej jemputan yang siap, bersama pautan kad anda.",
      description: "Alat percuma: tulis mesej jemputan kahwin untuk WhatsApp dalam nada rasmi, santai atau dengan doa, dalam BM, Inggeris, Cina atau Tamil. Salin atau buka terus di WhatsApp.",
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
      description: "Free tool: write a wedding invitation message for WhatsApp in a formal, casual or prayerful tone, in BM, English, Chinese or Tamil. Copy it or open it in WhatsApp.",
      lead: "Pick a tone, fill in the event details and copy the finished message. The card link sits on its own line so WhatsApp shows your card's picture.",
      sections: [
        { h: "So your message gets read", b: [
          ["ul", ["Add the person's name for family and close friends. A message that uses their name reads as an invitation, not an advert.", "For respected elders, call first and send the message after.", "Send in small batches through the day, not all at once late at night."]],
          ["tip", "'Open in WhatsApp' opens WhatsApp with this message. You still choose who gets it and press send yourself."],
          ["go", "Read: How to share a digital card on WhatsApp", "/panduan/kongsi-kad-digital-whatsapp"]
        ] }
      ],
      cta: ctaCard.en
    },
    zh: {
      title: "WhatsApp 邀请讯息生成器",
      short: "选择语气，填上姓名和日期，即可复制附有请柬链接的现成邀请讯息。",
      description: "免费工具：为 WhatsApp 撰写婚礼邀请讯息，可选正式、轻松或附祈祷的语气，提供马来文、英文、中文或淡米尔文版本。可直接复制，或在 WhatsApp 打开。",
      lead: "选择语气，填上婚礼详情，复制写好的讯息。请柬链接单独放在一行，WhatsApp 就会显示您请柬的图片。",
      sections: [
        { h: "让您的讯息被认真阅读", b: [
          ["ul", ["给家人和好友的讯息，加上对方的称呼。写上名字的讯息读起来像邀请，而不是广告。", "对于德高望重的长辈，先打电话，之后再发讯息。", "一天内分小批发送，不要在深夜一次全部发出。"]],
          ["tip", "“在 WhatsApp 打开”会带着这则讯息打开 WhatsApp。收件人仍由您自己选择，也由您自己按发送。"],
          ["go", "阅读：如何在 WhatsApp 分享电子请柬", "/panduan/kongsi-kad-digital-whatsapp"]
        ] }
      ],
      cta: ctaCard.zh
    },
    ta: {
      title: "WhatsApp அழைப்புச் செய்தி எழுதி",
      short: "தொனியைத் தேர்ந்தெடுத்து, பெயர்களையும் தேதியையும் நிரப்புங்கள். உங்கள் அழைப்பிதழ் இணைப்புடன் தயாரான அழைப்புச் செய்தியை நகலெடுங்கள்.",
      description: "இலவசக் கருவி: WhatsApp-க்கான திருமண அழைப்புச் செய்தியை முறையான, இயல்பான அல்லது துஆவுடன் கூடிய தொனியில், மலாய், ஆங்கிலம், சீனம் அல்லது தமிழில் எழுதுங்கள். நகலெடுக்கலாம் அல்லது நேரடியாக WhatsApp-இல் திறக்கலாம்.",
      lead: "தொனியைத் தேர்ந்தெடுத்து, நிகழ்வு விவரங்களை நிரப்பி, தயாரான செய்தியை நகலெடுங்கள். அழைப்பிதழ் இணைப்பு தனி வரியில் இருப்பதால், WhatsApp உங்கள் அழைப்பிதழின் படத்தைக் காட்டும்.",
      sections: [
        { h: "உங்கள் செய்தி கவனிக்கப்பட", b: [
          ["ul", ["குடும்பத்தினருக்கும் நெருங்கிய நண்பர்களுக்கும் அவர்களின் பெயரைச் சேருங்கள். பெயர் குறிப்பிடும் செய்தி விளம்பரமாக அல்ல, அழைப்பாக உணரப்படும்.", "மதிப்புக்குரிய பெரியவர்களுக்கு முதலில் தொலைபேசியில் அழைத்து, பிறகு செய்தி அனுப்புங்கள்.", "இரவு தாமதமாக ஒரே நேரத்தில் எல்லோருக்கும் அனுப்பாமல், நாள் முழுவதும் சிறு குழுக்களாக அனுப்புங்கள்."]],
          ["tip", "'WhatsApp-இல் திறக்கவும்' பொத்தான் இந்தச் செய்தியுடன் WhatsApp-ஐத் திறக்கும். யாருக்கு அனுப்புவது என்பதை நீங்களே தேர்ந்தெடுத்து, அனுப்பு பொத்தானையும் நீங்களே அழுத்துவீர்கள்."],
          ["go", "படியுங்கள்: டிஜிட்டல் அழைப்பிதழை WhatsApp-இல் பகிர்வது எப்படி", "/panduan/kongsi-kad-digital-whatsapp"]
        ] }
      ],
      cta: ctaCard.ta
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
    },
    zh: {
      title: "请柬应该什么时候发？3 个月时间表",
      short: "从“预留日期”通知到致谢：每个邀请步骤该在什么时候进行。",
      description: "请柬应该什么时候发？简单时间表：约 3 个月前发预留日期通知，6 至 8 周前发请柬，按酒席或餐饮商要求的日期截止 RSVP。",
      lead: "发得太早，宾客会忘记；发得太迟，他们已另有安排。这是一份适用于电子或印刷请柬的简单时间表。",
      sections: [
        { h: "简而言之", b: [
          ["ol", ["约 3 个月前：给家人和远方宾客发“预留日期”通知。", "6 至 8 周前：发出请柬。", "3 周前：提醒尚未回复的宾客。", "2 周前（或按酒席的截止日期）：截止 RSVP，确认人数。", "一周前：再次分享地点和流程。", "前一天：简短提醒。", "婚礼后：向宾客致谢。"]],
          ["go", "为您的婚礼算出日期", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "为什么是 6 至 8 周？", b: [
          ["p", "宾客需要时间请假、安排回乡行程和规划周末。早于两个月，请柬容易被其他讯息淹没；迟于一个月，很多人已经有了安排。"],
          ["p", "如果婚礼适逢学校假期或节庆期间，许多喜宴挤在同几个周末，就在这个范围内尽量早一点发。"]
        ] },
        { h: "预留日期：发给谁？", b: [
          ["p", "“预留日期”通知不需要完整的请柬，一则写明日期和城镇的简短讯息就够了。发给直系亲属、好友，以及需要坐飞机前来或请长假的人。"]
        ] },
        { h: "按酒席的截止日期定 RSVP 截止日", b: [
          ["p", "问清楚酒席或餐饮商和场地何时需要最终人数，再把 RSVP 截止日定在那之前几天，让您有时间联络尚未回复的人。"],
          ["tip", "使用 Warkah Kad，每一份回复都会进入 RSVP 面板，并按男方和女方分开。您可以下载宾客名单（CSV）交给酒席或餐饮商。"]
        ] },
        { h: "印刷请柬需要更多时间", b: [
          ["p", "电子请柬在发布当天就能发出。印刷请柬需要时间核对样稿、印刷和寄送，如果两种都要，请提早开始。"]
        ] }
      ],
      cta: ctaCard.zh
    },
    ta: {
      title: "திருமண அழைப்பிதழை எப்போது அனுப்ப வேண்டும்? 3 மாத கால அட்டவணை",
      short: "'தேதியை ஒதுக்குங்கள்' அறிவிப்பு முதல் நன்றி வரை: அழைப்பின் ஒவ்வொரு படியும் எப்போது நடக்க வேண்டும்.",
      description: "திருமண அழைப்பிதழை எப்போது அனுப்ப வேண்டும்? சுருக்கமான கால அட்டவணை: சுமார் 3 மாதங்களுக்கு முன் 'தேதியை ஒதுக்குங்கள்' அறிவிப்பு, 6 முதல் 8 வாரங்களுக்கு முன் அழைப்பிதழ், உணவு வழங்குநரின் கடைசி தேதிக்கு ஏற்ப RSVP முடிவு.",
      lead: "மிக முன்னதாக அனுப்பினால் விருந்தினர் மறந்துவிடுவார்கள். மிகத் தாமதமாக அனுப்பினால் அவர்களுக்கு ஏற்கெனவே வேறு திட்டங்கள் இருக்கும். டிஜிட்டல் அல்லது அச்சிடப்பட்ட திருமண அழைப்பிதழுக்கான எளிய கால அட்டவணை இதோ.",
      sections: [
        { h: "சுருக்கமாக", b: [
          ["ol", ["சுமார் 3 மாதங்களுக்கு முன்: குடும்பத்தினருக்கும் தொலைவில் உள்ள விருந்தினர்களுக்கும் 'தேதியை ஒதுக்குங்கள்' அறிவிப்பு.", "6 முதல் 8 வாரங்களுக்கு முன்: அழைப்பிதழை அனுப்புங்கள்.", "3 வாரங்களுக்கு முன்: RSVP பதில் அளிக்காதவர்களுக்கு நினைவூட்டுங்கள்.", "2 வாரங்களுக்கு முன் (அல்லது உணவு வழங்குநரின் கடைசி தேதிக்கு ஏற்ப): RSVP-ஐ முடித்து எண்ணிக்கையை உறுதிசெய்யுங்கள்.", "ஒரு வாரத்துக்கு முன்: இடத்தையும் நிகழ்ச்சி நிரலையும் மீண்டும் பகிருங்கள்.", "முந்தைய நாள்: ஒரு சிறிய நினைவூட்டல்.", "திருமணத்துக்குப் பிறகு: நன்றிச் செய்தி."]],
          ["go", "உங்கள் திருமணத்துக்கான தேதிகளைக் கணக்கிடுங்கள்", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "ஏன் 6 முதல் 8 வாரங்கள்?", b: [
          ["p", "விருந்தினர்களுக்கு விடுப்பு எடுக்கவும், சொந்த ஊருக்குப் பயணம் செய்யத் திட்டமிடவும், வார இறுதிகளை ஒழுங்குபடுத்தவும் நேரம் தேவை. இரண்டு மாதங்களுக்கு முன்னதாக அனுப்பினால், அழைப்பிதழ் மற்ற செய்திகளுக்கு இடையில் புதைந்துவிடும். ஒரு மாதத்தை விடத் தாமதமாக அனுப்பினால், பலருக்கு ஏற்கெனவே திட்டங்கள் இருக்கும்."],
          ["p", "பள்ளி விடுமுறை அல்லது பண்டிகைக் காலத்தில் திருமணம் வந்தால், பல திருமணங்கள் ஒரே வார இறுதிகளில் நடக்கும்; அப்போது இந்த வரம்பின் முற்பகுதியிலேயே அனுப்புங்கள்."]
        ] },
        { h: "'தேதியை ஒதுக்குங்கள்': யாருக்கு?", b: [
          ["p", "'தேதியை ஒதுக்குங்கள்' அறிவிப்புக்கு முழு அழைப்பிதழ் தேவையில்லை. தேதியும் ஊரும் கொண்ட ஒரு சிறிய செய்தி போதும். நெருங்கிய குடும்பத்தினர், நெருங்கிய நண்பர்கள், விமானத்தில் வர வேண்டியவர்கள் அல்லது நீண்ட விடுப்பு எடுக்க வேண்டியவர்களுக்கு அனுப்புங்கள்."]
        ] },
        { h: "உணவு வழங்குநருக்கு ஏற்ப RSVP கடைசி தேதி", b: [
          ["p", "இறுதி விருந்தினர் எண்ணிக்கை எப்போது தேவை என்று உணவு வழங்குநரிடமும் மண்டபத்திடமும் கேளுங்கள். அதற்குச் சில நாட்கள் முன்பே RSVP-ஐ முடித்துவிடுங்கள்; அப்போதுதான் பதில் அளிக்காதவர்களைத் தொடர்புகொள்ள நேரம் இருக்கும்."],
          ["tip", "Warkah Kad-இல், ஒவ்வொரு பதிலும் மணமகன் தரப்பு, மணமகள் தரப்பு எனப் பிரிக்கப்பட்டு உங்கள் RSVP பலகையில் சேரும். உணவு வழங்குநருக்காக விருந்தினர் பட்டியலை (CSV) பதிவிறக்கலாம்."]
        ] },
        { h: "அச்சிடப்பட்ட அழைப்பிதழ்களுக்கு அதிக நேரம் தேவை", b: [
          ["p", "டிஜிட்டல் அழைப்பிதழை வெளியிட்ட அதே நாளிலேயே அனுப்பலாம். அச்சிடப்பட்ட அழைப்பிதழ்களுக்கு வரைவைச் சரிபார்க்கவும், அச்சிடவும், அனுப்பவும் நேரம் தேவை; இரண்டும் வேண்டுமென்றால் முன்னதாகவே தொடங்குங்கள்."]
        ] }
      ],
      cta: ctaCard.ta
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
          ["ul", ["Ejaan nama dan gelaran (Dato', Datin, Haji, Hajah) dengan keluarga.", "Masa dengan jelas: 11.00 pagi hingga 4.00 petang, bukan 11-4.", "Tarikh penuh dengan hari: Sabtu, 12 Jun 2027.", "Alamat penuh dan pautan peta yang betul.", "Nombor telefon untuk dihubungi, dengan izin pemiliknya."]]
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
          ["ul", ["Names and titles (Dato', Datin, Haji, Hajah) with your family.", "Clear times: 11.00 am to 4.00 pm, not 11-4.", "The full date with the day: Saturday, 12 June 2027.", "The full address and the right map link.", "Contact numbers, with their owners' permission."]]
        ] }
      ],
      cta: ctaCard.en
    },
    zh: {
      title: "请柬用语范例：正式、轻松与古兰经经文",
      short: "马来婚礼请柬的一般排版、可复制的邀请用语，以及最常用的古兰经经文。",
      description: "可复制的请柬用语范例：父母名义的正式邀请、新人名义的轻松邀请、结尾语，以及马来婚礼请柬上最常用的古兰经经文。",
      lead: "可以直接复制再修改的用语：父母名义的正式邀请、新人名义的轻松邀请、结尾语和古兰经经文。",
      sections: [
        { h: "请柬的一般排版", b: [
          ["ol", ["开头：Bismillah、问候语或一段古兰经经文。", "邀请语，通常以父母作为主家的名义。", "新人姓名。", "日期（连同星期）、时间和地点。", "婚宴流程。", "RSVP、地点和联络电话。", "结尾语或祝祷。"]]
        ] },
        { h: "正式邀请（父母名义）", b: [
          ["tpl", "Assalamualaikum warahmatullahi wabarakatuh。\n[父亲姓名] 与 [母亲姓名] 谨定于吉日为爱女 [新娘姓名] 与 [新郎姓名] 举行婚礼，恭请阁下阖府光临。", "嫁女儿"],
          ["tpl", "感谢真主的恩典，我们全家诚挚邀请您出席爱子 [新郎姓名] 与 [新娘姓名] 的婚宴（walimatul urus）。", "娶媳妇"]
        ] },
        { h: "轻松邀请（新人名义）", b: [
          ["tpl", "怀着感恩的心，我们诚邀您一同庆祝我们的大喜之日。有您在场，对我们两人意义非凡。", "温馨有礼"],
          ["tpl", "我们要结婚啦！一起来吃喜酒、拍照，和我们一起庆祝。少了你就不完整了。", "给朋友"]
        ] },
        { h: "结尾语", b: [
          ["tpl", "承蒙光临并给予祝福，我们不胜感激，谨此先致谢意。", "正式"],
          ["tpl", "期待您来为我们的婚礼增添光彩。愿真主让您一路平安。", "附祈祷"]
        ] },
        { h: "最常用的古兰经经文", b: [
          ["p", "这些经文都收录在 Warkah Kad 的制作工具中，并附有马来文和英文译文（下方以英文显示）。只选一段就好，以免请柬显得太拥挤。"],
          ["node", ayatList],
          ["tip", "如果您自行印刷阿拉伯文经文，印刷前请先对照古兰经（mushaf）或请教宗教老师。"]
        ] },
        { h: "发布前检查", b: [
          ["ul", ["与家人核对姓名和称号（Dato'、Datin、Haji、Hajah）。", "时间写清楚：上午11时至下午4时，而不是 11-4。", "完整日期连同星期：2027年6月12日（星期六）。", "完整地址和正确的地图链接。", "联络电话，须先征得本人同意。"]]
        ] }
      ],
      cta: ctaCard.zh
    },
    ta: {
      title: "திருமண அழைப்பிதழ் வாசக மாதிரிகள்: முறையான, இயல்பான, குர்ஆன் வசனங்கள்",
      short: "மலாய் திருமண அழைப்பிதழின் வழக்கமான அமைப்பு, நகலெடுக்கக்கூடிய அழைப்பு வாசகங்கள், அடிக்கடி பயன்படுத்தப்படும் குர்ஆன் வசனங்கள்.",
      description: "நகலெடுக்கக்கூடிய திருமண அழைப்பிதழ் வாசகங்கள்: பெற்றோரின் முறையான அழைப்பு, மணமக்களின் இயல்பான அழைப்பு, நிறைவு வரிகள், மலாய் திருமண அழைப்பிதழ்களில் அடிக்கடி பயன்படுத்தப்படும் குர்ஆன் வசனங்கள்.",
      lead: "நகலெடுத்து மாற்றிக்கொள்ளக்கூடிய வரிகள்: பெற்றோரின் முறையான அழைப்பு, மணமக்களின் இயல்பான அழைப்பு, நிறைவு வரிகள், குர்ஆன் வசனங்கள்.",
      sections: [
        { h: "திருமண அழைப்பிதழின் வழக்கமான அமைப்பு", b: [
          ["ol", ["தொடக்கம்: பிஸ்மில்லாஹ், ஸலாம் அல்லது ஒரு குர்ஆன் வசனம்.", "அழைப்பு வாசகம், பொதுவாக விருந்தளிக்கும் பெற்றோரின் சார்பில்.", "மணமக்களின் பெயர்கள்.", "தேதி (கிழமையுடன்), நேரம், இடம்.", "நிகழ்ச்சி நிரல்.", "RSVP, இடம், தொடர்பு எண்.", "நிறைவு வரி அல்லது துஆ."]]
        ] },
        { h: "முறையான அழைப்பு (பெற்றோர் சார்பில்)", b: [
          ["tpl", "Assalamualaikum warahmatullahi wabarakatuh.\n[தந்தையின் பெயர்] - [தாயின் பெயர்] ஆகிய நாங்கள், எங்கள் அன்பு மகள் [மணமகள் பெயர்] அவர்களுக்கும் [மணமகன் பெயர்] அவர்களுக்கும் நடைபெறும் திருமண விழாவுக்குத் தாங்கள் குடும்பத்துடன் வருகை தருமாறு அன்புடன் அழைக்கிறோம்.", "மகளுக்கு"],
          ["tpl", "அல்லாஹ்வுக்கு நன்றி செலுத்தி, எங்கள் அன்பு மகன் [மணமகன் பெயர்] அவர்களுக்கும் [மணமகள் பெயர்] அவர்களுக்கும் நடைபெறும் திருமண விருந்துக்கு (walimatul urus) எங்கள் குடும்பத்தின் சார்பில் தங்களை அன்புடன் அழைக்கிறோம்.", "மகனுக்கு"]
        ] },
        { h: "இயல்பான அழைப்பு (மணமக்கள் சார்பில்)", b: [
          ["tpl", "நன்றி நிறைந்த உள்ளத்துடன், எங்கள் திருமண நாளை எங்களுடன் கொண்டாட உங்களை அழைக்கிறோம். உங்கள் வருகை எங்கள் இருவருக்கும் மிகவும் அர்த்தமுள்ளதாக இருக்கும்.", "அன்பும் மரியாதையும்"],
          ["tpl", "எங்களுக்குக் கல்யாணம்! சாப்பிட, படம் எடுக்க, எங்களுடன் கொண்டாட வாருங்கள். நீங்கள் இல்லாமல் விழா நிறைவடையாது.", "நண்பர்களுக்கு"]
        ] },
        { h: "நிறைவு வரிகள்", b: [
          ["tpl", "தங்கள் வருகையையும் ஆசீர்வாதத்தையும் பெரிதும் மதிக்கிறோம். முன்கூட்டியே நன்றி.", "முறைசார்"],
          ["tpl", "எங்கள் சிறப்பு நாளில் நீங்கள் கலந்துகொள்வீர்கள் என்று நம்புகிறோம். அல்லாஹ் உங்கள் பயணத்தை எளிதாக்குவானாக.", "துஆவுடன்"]
        ] },
        { h: "அடிக்கடி பயன்படுத்தப்படும் குர்ஆன் வசனங்கள்", b: [
          ["p", "இந்த வசனங்கள் Warkah Kad அழைப்பிதழ் உருவாக்கியில், மலாய் மற்றும் ஆங்கில மொழிபெயர்ப்புடன் உள்ளன (கீழே பொருள் ஆங்கிலத்தில் காட்டப்படுகிறது). அழைப்பிதழ் நெரிசலாகத் தோன்றாமல் இருக்க ஒன்றை மட்டும் தேர்ந்தெடுங்கள்."],
          ["node", ayatList],
          ["tip", "அரபு எழுத்தை நீங்களே அச்சிட்டால், அச்சிடுவதற்கு முன் முஸ்ஹஃப் உடன் ஒப்பிட்டோ சமய ஆசிரியரிடம் கேட்டோ சரிபாருங்கள்."]
        ] },
        { h: "வெளியிடுவதற்கு முன் சரிபாருங்கள்", b: [
          ["ul", ["பெயர்களையும் பட்டங்களையும் (Dato', Datin, Haji, Hajah) குடும்பத்தினருடன் சரிபாருங்கள்.", "தெளிவான நேரம்: காலை 11.00 முதல் மாலை 4.00 வரை, 11-4 என்று அல்ல.", "கிழமையுடன் முழுத் தேதி: சனிக்கிழமை, 12 ஜூன் 2027.", "முழு முகவரியும் சரியான வரைபட இணைப்பும்.", "தொடர்பு எண்கள், அவற்றின் உரிமையாளர்களின் அனுமதியுடன்."]]
        ] }
      ],
      cta: ctaCard.ta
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
    },
    zh: {
      title: "如何在 WhatsApp 分享电子请柬，又不像在刷屏",
      short: "先发给谁、何时发、写什么，以及如何礼貌地提醒宾客。",
      description: "如何在 WhatsApp 礼貌地分享电子请柬：私下个别发送、链接单独一行、挑选合适的时间，并只提醒尚未回复的宾客。",
      lead: "电子请柬让邀请更方便，但发送的方式依然重要。几个小小的礼节，能让您的邀请显得亲切用心，而不像转发的连锁讯息。",
      sections: [
        { h: "1. 先个别私发，再发群组", b: [
          ["p", "直系亲属、长辈和好友，应该个别收到写上他们称呼的邀请。对于德高望重的长辈，先打电话，之后再发链接。"],
          ["p", "对于更广的亲友圈，可以使用 WhatsApp 广播列表（broadcast）：每个人收到时就像一则私人讯息。广播只会送达已储存您号码的人。避免为了发请柬而把一大群人拉进新群组。"]
        ] },
        { h: "2. 讯息简短，链接单独一行", b: [
          ["p", "写两三行就好：谁结婚、何时、在哪里。把请柬链接单独放在讯息最后一行。WhatsApp 会显示请柬的图片和标题，宾客一看就知道该点哪里。"],
          ["tip", "每张 Warkah 请柬都有与设计相配的分享图片，也可以用您自己的照片，所以链接在 WhatsApp 里看起来整齐美观。"],
          ["go", "撰写您的邀请讯息", "/panduan/mesej-jemputan-whatsapp"]
        ] },
        { h: "3. 挑选合适的时间", b: [
          ["ul", ["在白天或傍晚发送，不要在深夜。", "分小批发送，方便您回答宾客的问题。", "按时间表进行：婚礼前 6 至 8 周发出请柬。"]],
          ["go", "为您的婚礼算出日期", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "4. 礼貌提醒，一次就好", b: [
          ["p", "在 RSVP 面板查看谁还没回复，并在婚礼前约三周，只给他们发一则简短提醒。婚礼前一周，再把地点和流程分享给会出席的宾客。"]
        ] },
        { h: "5. 别忘了不用智能手机的宾客", b: [
          ["p", "有些宾客更喜欢印刷请柬。Warkah 可以为他们准备同款设计的 PDF 请柬或 A6 印刷请柬。"]
        ] }
      ],
      cta: ctaCard.zh
    },
    ta: {
      title: "டிஜிட்டல் திருமண அழைப்பிதழை ஸ்பேம் போல் தோன்றாமல் WhatsApp-இல் பகிர்வது எப்படி",
      short: "முதலில் யாருக்கு, எப்போது அனுப்புவது, என்ன எழுதுவது, விருந்தினர்களுக்கு மரியாதையாக நினைவூட்டுவது எப்படி.",
      description: "டிஜிட்டல் திருமண அழைப்பிதழை WhatsApp-இல் மரியாதையாகப் பகிர்வது எப்படி: தனிப்பட்ட முறையில் அனுப்புங்கள், இணைப்பைத் தனி வரியில் வையுங்கள், பொருத்தமான நேரத்தைத் தேர்ந்தெடுங்கள், பதில் அளிக்காதவர்களுக்கு மட்டும் நினைவூட்டுங்கள்.",
      lead: "டிஜிட்டல் அழைப்பிதழ் அழைப்பதை எளிதாக்குகிறது, ஆனால் அதை அனுப்பும் விதம் இன்னும் முக்கியம். சில சிறிய மரியாதைகள் உங்கள் அழைப்பை முன்னனுப்பப்பட்ட சங்கிலிச் செய்தி போல் அல்லாமல், தனிப்பட்டதாக உணர வைக்கும்.",
      sections: [
        { h: "1. முதலில் தனிப்பட்ட முறையில், பிறகு குழுக்களில்", b: [
          ["p", "நெருங்கிய குடும்பத்தினர், பெரியவர்கள், நெருங்கிய நண்பர்கள் ஆகியோருக்கு அவர்களின் பெயருடன் தனிப்பட்ட முறையில் அழைப்பு செல்ல வேண்டும். மதிப்புக்குரிய பெரியவர்களுக்கு முதலில் தொலைபேசியில் அழைத்து, பிறகு இணைப்பை அனுப்புங்கள்."],
          ["p", "பரந்த வட்டத்துக்கு WhatsApp ஒளிபரப்புப் பட்டியலை (broadcast) பயன்படுத்துங்கள்: ஒவ்வொருவரும் அதைத் தனிப்பட்ட செய்தியாகவே பெறுவார்கள். உங்கள் எண்ணைச் சேமித்து வைத்திருப்பவர்களுக்கு மட்டுமே ஒளிபரப்பு சென்றடையும். அழைப்புக்காக மட்டும் பலரைப் புதிய குழுவில் சேர்ப்பதைத் தவிருங்கள்."]
        ] },
        { h: "2. சிறிய செய்தி, தனி வரியில் இணைப்பு", b: [
          ["p", "இரண்டு மூன்று வரிகள் எழுதுங்கள்: யாருக்குத் திருமணம், எப்போது, எங்கே. அழைப்பிதழ் இணைப்பைச் செய்தியின் இறுதியில் தனி வரியில் வையுங்கள். WhatsApp அழைப்பிதழின் படத்தையும் தலைப்பையும் காட்டும்; எதைத் தொட வேண்டும் என்று விருந்தினர்களுக்கு உடனே தெரியும்."],
          ["tip", "ஒவ்வொரு Warkah அழைப்பிதழுக்கும் அதன் வடிவமைப்புக்கு ஏற்ற பகிர்வுப் படம் உண்டு, அல்லது உங்கள் சொந்தப் படத்தைப் பயன்படுத்தலாம்; எனவே இணைப்பு WhatsApp-இல் நேர்த்தியாகத் தெரியும்."],
          ["go", "உங்கள் அழைப்புச் செய்தியை எழுதுங்கள்", "/panduan/mesej-jemputan-whatsapp"]
        ] },
        { h: "3. பொருத்தமான நேரத்தைத் தேர்ந்தெடுங்கள்", b: [
          ["ul", ["பகலில் அல்லது மாலையின் தொடக்கத்தில் அனுப்புங்கள், இரவு தாமதமாக அல்ல.", "கேள்விகளுக்குப் பதில் சொல்ல நேரம் இருக்க, சிறு குழுக்களாக அனுப்புங்கள்.", "கால அட்டவணையைப் பின்பற்றுங்கள்: திருமணத்துக்கு 6 முதல் 8 வாரங்களுக்கு முன் அழைப்பிதழ்."]],
          ["go", "உங்கள் திருமணத்துக்கான தேதிகளைக் கணக்கிடுங்கள்", "/panduan/perancang-tarikh-jemputan"]
        ] },
        { h: "4. மரியாதையாக, ஒருமுறை மட்டும் நினைவூட்டுங்கள்", b: [
          ["p", "RSVP பலகையில் யார் இன்னும் பதில் அளிக்கவில்லை என்று பார்த்து, திருமணத்துக்குச் சுமார் மூன்று வாரங்களுக்கு முன் அவர்களுக்கு மட்டும் ஒரு சிறிய நினைவூட்டலை அனுப்புங்கள். ஒரு வாரத்துக்கு முன், வருபவர்களுடன் இடத்தையும் நிகழ்ச்சி நிரலையும் மீண்டும் பகிருங்கள்."]
        ] },
        { h: "5. திறன்பேசி இல்லாத விருந்தினர்களை மறவாதீர்கள்", b: [
          ["p", "சில விருந்தினர்கள் அச்சிடப்பட்ட அழைப்பிதழையே விரும்புவார்கள். Warkah அவர்களுக்காக அதே வடிவமைப்பில் PDF அழைப்பிதழையோ அச்சிடப்பட்ட A6 அழைப்பிதழ்களையோ தயாரித்துத் தரும்."]
        ] }
      ],
      cta: ctaCard.ta
    }
  }
];

/** The four shown on the home page: the two tools, then the two guides most people look for. */
export const HOME_GUIDES = ["perancang-tarikh-jemputan", "mesej-jemputan-whatsapp", "bila-hantar-kad-kahwin", "contoh-ayat-kad-kahwin"];
export const MASCOT = { still: "/brand/mascot/dovi-membaca.webp", moving: "/brand/mascot/dovi-membaca-anim.webp" };
