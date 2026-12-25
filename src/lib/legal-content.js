// Warkah Kad's three public policies, in Bahasa Malaysia and English, in the same shape as Warkah Kenang's (src/lib/legal-content.js
// there): LEGAL[kind][lang] = { title, intro, sections: [{ id, h, p | ul }] }. Review the wording before publishing a change.
import { BUSINESS } from "./business.js";
import { DELIVERY } from "../../shared/print-prices.js";

export const LEGAL_UPDATED = "2026-12-25";
export const LEGAL_UPDATED_LABEL = { ms: "25 Disember 2026", en: "25 December 2026" };
export const POLICY_ROUTES = { privacy: "/privasi", terms: "/terma", refund: "/terma/bayaran-balik" };

const company = `${BUSINESS.name} (${BUSINESS.registration} / ${BUSINESS.registrationAlternate})`;
const contact = BUSINESS.email;   // the phone number is not shown for now
const days = ({ min, max }) => `${min}–${max}`;
const section = (id, ms, en, msText, enText, kind = "p") => ({ id, ms: { h: ms, [kind]: msText }, en: { h: en, [kind]: enText } });
const doc = (ms, en, msIntro, enIntro, sections) => Object.fromEntries(["ms", "en"].map((lang) => [lang, {
  title: lang === "ms" ? ms : en, intro: lang === "ms" ? msIntro : enIntro, sections: sections.map((s) => ({ id: s.id, ...s[lang] }))
}]));

const identityMS = `Warkah Kad ialah perkhidmatan kad kahwin digital yang dikendalikan oleh ${company}, ${BUSINESS.address}. Hubungi kami melalui ${contact}. Polisi ini meliputi Warkah Kad di ${BUSINESS.origin}.`;
const identityEN = `Warkah Kad is a digital wedding card service operated by ${company}, ${BUSINESS.address}. Contact us at ${contact}. This policy covers Warkah Kad at ${BUSINESS.origin}.`;
const rightsMS = "Tiada apa-apa dalam polisi ini mengehadkan hak pengguna atau tanggungjawab kami yang tidak boleh diketepikan di bawah undang-undang Malaysia.";
const rightsEN = "Nothing in this policy limits consumer rights or our obligations that cannot be excluded under Malaysian law.";

export const LEGAL = {
  privacy: doc("Notis Privasi", "Privacy Notice",
    "Notis ini menerangkan maklumat yang Warkah Kad kumpul, cara kami menggunakannya dan pilihan anda, untuk pemilik kad, tetamu dan orang yang menghubungi kami.",
    "This notice explains the information Warkah Kad collects, how we use it and your choices, for card owners, guests and people who contact us.", [
    section("kami", "1. Siapa kami", "1. Who we are", [identityMS + " Untuk pertanyaan, aduan atau permintaan privasi, hubungi kami dalam Bahasa Melayu atau Inggeris."],
      [identityEN + " Contact us in Malay or English with questions, complaints or privacy requests."]),
    section("akaun", "2. Akaun dan keselamatan", "2. Accounts and security",
      ["Kami memerlukan e-mel anda untuk menghantar kod log masuk dan mesej keselamatan. Tanpanya anda tidak boleh mengurus kad. Jika anda log masuk dengan Google, kami menerima alamat e-mel yang disahkan oleh Google sahaja. Kami memproses alamat IP, kuki sesi, masa akses, ID akaun dan rekod tindakan untuk mengehadkan penyalahgunaan, menyiasat insiden dan melindungi akaun. Kami tidak menggunakan kuki pengiklanan."],
      ["We require your email for sign-in codes and security messages. Without it you cannot manage a card. If you sign in with Google, we receive only the email address Google has verified. We process IP addresses, session cookies, access times, account IDs and activity records to limit abuse, investigate incidents and protect accounts. We do not use advertising cookies."]),
    section("kad", "3. Maklumat kad dan orang lain", "3. Invitation content and other people",
      ["Pemilik memberikan nama, tarikh, tempat, alamat dan butiran majlis untuk membina kad. Maklumat pilihan termasuk nombor telefon, gambar, muzik, pautan peta, hadiah dan kod QR DuitNow. Dapatkan kebenaran sebelum berkongsi data orang lain, termasuk kebenaran ibu bapa atau penjaga untuk kanak-kanak. Jangan masukkan maklumat yang anda mahu rahsiakan."],
      ["Owners supply names, dates, venue, address and event details to create the invitation. Optional content includes phone numbers, photos, music, map links, gifts and DuitNow QR codes. Obtain permission before sharing other people’s information, including parental or guardian permission for children. Leave out information you want to keep private."]),
    section("akses", "4. Siapa yang boleh melihatnya", "4. Who can see it",
      ["Pemilik dan pentadbir yang diberi kuasa boleh mengakses draf serta rekod tetamu untuk urusan perkhidmatan, bantuan dan keselamatan. Sesiapa yang menerima pautan pratonton atau kad terbitan boleh melihat serta berkongsi kandungannya. Pemilik boleh menarik balik kad, dan kad dipadam secara automatik 60 hari selepas majlis (bahagian 8). Salinan yang telah disimpan oleh penerima mungkin kekal."],
      ["Owners and authorised administrators can access drafts and guest records for service operations, support and security. Anyone with a preview or published invitation link can view and share its content. Owners can withdraw the card, and cards are deleted automatically 60 days after the event (section 8). Copies saved by recipients may remain."]),
    section("tetamu", "5. Pilihan tetamu", "5. Guest choices",
      ["Anda boleh melihat kad tanpa menjawab. Untuk RSVP, berikan nama, kehadiran dan bilangan tetamu supaya penganjur boleh merancang majlis. Untuk menempah hadiah, nama dan pilihan diperlukan. Orang lain melihat jumlah kehadiran dan status hadiah. Jika anda menulis ucapan, nama dan ucapan anda dipaparkan kepada sesiapa yang mempunyai pautan kad."],
      ["You can view a card without responding. To RSVP, provide your name, attendance and party size so the organiser can plan the event. Reserving a gift requires your name and choice. Other visitors see attendance totals and gift availability. If you add a wish, anyone with the card link can see your name and message."]),
    section("pesanan", "6. Bayaran, cetakan dan penghantaran", "6. Payments, printing and delivery",
      ["Kami menggunakan e-mel, maklumat pesanan, amaun, rujukan dan status pembayaran untuk mengurus pesanan, bayaran balik dan pertikaian. Butiran kad bayaran atau perbankan anda dimasukkan di halaman CHIP, bukan di Warkah Kad. Pesanan cetakan memerlukan nombor WhatsApp untuk semakan draf, nama penerima dan alamat penghantaran."],
      ["We use email, order details, amounts, references and payment status to fulfil orders and handle refunds and disputes. Your card or banking details are entered on CHIP’s page, not on Warkah Kad. Print orders require a WhatsApp number for proof review, a recipient name and a delivery address."]),
    section("pihak", "7. Penyedia perkhidmatan dan pemindahan", "7. Providers and transfers",
      ["Cloudflare menyediakan pengehosan, pangkalan data dan storan. Resend menghantar e-mel. CHIP memproses bayaran dalam talian. Google mengesahkan log masuk jika anda memilihnya. WhatsApp, pencetak dan kurier menerima butiran yang diperlukan untuk bantuan atau penghantaran. Penyedia mungkin memproses data di luar Malaysia. Kami tidak menjual data anda. Kami boleh mendedahkan maklumat apabila dikehendaki oleh undang-undang."],
      ["Cloudflare provides hosting, databases and storage. Resend delivers email. CHIP handles online payments. Google verifies sign-in if you choose it. WhatsApp, printers and couriers receive details needed for support or delivery. Providers may process information outside Malaysia. We do not sell your information. We may disclose information where the law requires it."]),
    section("simpan", "8. Tempoh simpanan", "8. Retention",
      ["Sesi pelanggan bertahan sehingga 30 hari. Kod tamat selepas 10 minit. Log e-mel kod dipadam selepas 30 hari dan log keselamatan selepas 365 hari. Pratonton tamat selepas tujuh hari. Draf tidak berbayar yang tidak aktif selama 90 hari diarkibkan dan kandungannya dipadam. Setiap kad, sama ada diterbitkan atau tidak, dipadam secara automatik 60 hari selepas tarikh majlis: pautan kad ditutup, dan butiran kad, jawapan RSVP, ucapan tetamu, pilihan hadiah serta gambar dan fail kad (termasuk PDF dan video yang dihantar) dipadam. Kami menghantar e-mel peringatan kepada pemilik kira-kira 7 hari sebelum itu, supaya senarai tetamu dan fail boleh dimuat turun. Alamat kad kekal dikhaskan dan tidak diberikan kepada orang lain. Rekod transaksi mungkin perlu disimpan untuk tujuan undang-undang dan perakaunan.", "Salinan sandaran disimpan dalam storan peribadi Cloudflare kami. Salinan fail dibuang dalam masa 7 hari selepas fail asal dipadam, termasuk fail kad yang dipadam selepas majlis. Salinan pangkalan data mingguan (termasuk rekod akaun, kad dan ucapan tetamu) disimpan sehingga 12 minggu, dan pangkalan data juga boleh dipulihkan ke mana-mana titik dalam 30 hari terakhir. Sandaran hanya digunakan untuk memulihkan perkhidmatan selepas kesilapan atau kerosakan."],
      ["Customer sessions last up to 30 days. Codes expire after 10 minutes. Code delivery logs are removed after 30 days and security logs after 365 days. Previews expire after seven days. Unpaid drafts idle for 90 days are archived and their contents removed. Every card, published or not, is deleted automatically 60 days after its event date: the card’s link closes, and its details, RSVP replies, guest wishes, gift choices, photos and files (including delivered PDFs and videos) are deleted. We email the owner a reminder about 7 days before, so the guest list and files can be downloaded. The card’s address stays reserved and is not given to anyone else. Transaction records may need to be kept for legal and accounting purposes.", "Backup copies are kept in our private Cloudflare storage. File copies are erased within 7 days after the original file is deleted, including the files of a card deleted after its event. Weekly database copies (including account records, card details and guest wishes) are kept for up to 12 weeks, and the database can also be restored to any point in the last 30 days. Backups are used only to restore the service after a mistake or failure."]),
    section("hak", "9. Hak dan pilihan anda", "9. Your rights and choices",
      [`Hubungi ${contact} dengan pautan kad dan butiran permintaan untuk akses, pembetulan, pemadaman atau menarik balik persetujuan. Kami mungkin perlu mengesahkan identiti anda. Jangan sekali-kali hantar kod log masuk. Anda juga boleh menghubungi Jabatan Perlindungan Data Peribadi Malaysia.`],
      [`Contact ${contact} with the card link and request details for access, correction, deletion or withdrawal of consent. We may verify your identity. Never share a sign-in code. You can also contact Malaysia’s Personal Data Protection Department.`])
  ]),

  terms: doc("Terma & Syarat", "Terms & Conditions",
    "Terma ini terpakai apabila anda menggunakan Warkah Kad. Dengan menggunakan perkhidmatan ini anda bersetuju dengan terma ini, Notis Privasi dan Polisi Bayaran Balik kami.",
    "These terms apply when you use Warkah Kad. By using the service you agree to these terms, our Privacy Notice and our Refund Policy.", [
    section("pengendali", "1. Pengendali dan skop", "1. Operator and scope", [identityMS], [identityEN]),
    section("khidmat", "2. Perkhidmatan", "2. The service",
      ["Warkah Kad membolehkan anda membina kad kahwin digital: memilih rekaan, mengisi butiran, melihat pratonton dan menerbitkannya pada satu pautan untuk jemputan, RSVP dan ucapan. Anda juga boleh menempah PDF atau kad bercetak. Ciri bergantung pada pakej yang dipilih."],
      ["Warkah Kad lets you build a digital wedding card: choose a design, fill in the details, preview it and publish it at one link for the invitation, RSVPs and wishes. You can also order a PDF or printed cards. Features depend on the package you choose."]),
    section("akaun", "3. Akaun anda", "3. Your account", [
      "Log masuk dengan kod yang dihantar ke e-mel anda atau dengan akaun Google. Anda bertanggungjawab ke atas e-mel dan peranti anda.",
      "Berikan maklumat yang betul. Satu akaun boleh mempunyai sehingga lima kad.",
      "Akaun adalah untuk anda sahaja dan tidak boleh dikongsi atau dipindahkan tanpa kebenaran kami."
    ], [
      "Sign in with a code sent to your email or with a Google account. You are responsible for your email and devices.",
      "Give accurate information. One account can hold up to five cards.",
      "The account is for you alone and may not be shared or transferred without our permission."
    ], "ul"),
    section("kandungan", "4. Kandungan anda", "4. Your content", [
      "Anda kekal memiliki kandungan yang anda muat naik dan taip. Anda memberi kami kebenaran untuk menyimpan, memproses dan memaparkannya di pautan kad anda, hanya untuk menjalankan perkhidmatan.",
      "Pastikan anda berhak menggunakan setiap gambar, lagu dan teks yang dimasukkan, dan mendapat kebenaran orang yang dinamakan atau ditunjukkan.",
      "Rekaan, lukisan, wajah doodle dan fon Warkah kekal milik Warkah atau pemberi lesennya dan hanya boleh digunakan dalam kad anda."
    ], [
      "You keep ownership of the content you upload and type. You let us store, process and display it at your card’s link, only to run the service.",
      "Make sure you have the right to use every photo, song and text you add, and the permission of the people named or shown.",
      "Warkah’s designs, drawings, doodle faces and fonts remain the property of Warkah or its licensors and may be used only in your card."
    ], "ul"),
    section("terbit", "5. Pratonton dan menerbitkan", "5. Preview and publishing", [
      "Membina dan melihat pratonton adalah percuma. Semak pratonton anda sebelum menerbitkan; menerbitkan menjadikan kad boleh dilihat oleh sesiapa yang mempunyai pautannya.",
      "Anda boleh mengubah kad yang diterbitkan dan menerbitkannya semula pada pautan yang sama, atau menarik balik kad pada bila-bila masa.",
      "Setiap kad dipadam secara automatik 60 hari selepas tarikh majlis, bersama jawapan RSVP, ucapan tetamu, gambar dan fail kad, seperti yang diterangkan dalam Notis Privasi. Kami menghantar e-mel peringatan kira-kira 7 hari sebelum itu. Muat turun senarai tetamu dan fail yang anda mahu simpan sebelum tarikh itu."
    ], [
      "Building and previewing are free. Check your preview before publishing; publishing makes the card visible to anyone with its link.",
      "You can change a published card and publish it again at the same link, or withdraw the card at any time.",
      "Every card is deleted automatically 60 days after its event date, with its RSVP replies, guest wishes, photos and files, as described in the Privacy Notice. We email you a reminder about 7 days before. Download the guest list and any files you want to keep before then."
    ], "ul"),
    section("harga", "6. Pakej, harga dan bayaran", "6. Packages, prices and payment", [
      "Setiap kad memerlukan satu bayaran sekali untuk diterbitkan, mengikut pakej yang dipilih (Asas atau Premium). Tiada langganan. Harga ditunjukkan sebelum anda membayar.",
      "Bayaran dibuat dalam talian melalui CHIP (FPX, kad, DuitNow QR atau e-dompet). Pakej aktif sebaik sahaja CHIP mengesahkan bayaran.",
      "Pakej adalah untuk satu kad dan tidak boleh dipindahkan ke kad lain."
    ], [
      "Each card needs one one-off payment to publish, according to the package you choose (Basic or Premium). There is no subscription. Prices are shown before you pay.",
      "Payment is made online through CHIP (FPX, card, DuitNow QR or e-wallet). The package activates as soon as CHIP confirms the payment.",
      "A package belongs to one card and cannot be moved to another card."
    ], "ul"),
    section("cetak", "7. PDF, video gerak dan kad bercetak", "7. PDF, motion video and printed cards", [
      "Kami menghantar draf melalui WhatsApp untuk semakan, dengan sehingga tiga pusingan pindaan. Cetakan, dan video akhir, hanya disediakan selepas anda mengesahkan draf akhir.",
      "Anda bertanggungjawab menyemak ejaan, nama, tarikh dan butiran dalam draf sebelum mengesahkannya.",
      `PDF siap dalam ${days(DELIVERY.pdf)} hari bekerja dan video gerak dalam ${days(DELIVERY.video)} hari bekerja selepas bayaran. Kad bercetak siap dalam ${days(DELIVERY.print)} hari bekerja selepas bayaran, kemudian dipos. Tempoh ini ialah anggaran dan boleh menjadi lebih lama jika semakan draf atau pindaan mengambil masa.`,
      "Kos penghantaran bergantung pada negeri. Masa penghantaran ialah anggaran kurier dan boleh berbeza."
    ], [
      "We send a proof over WhatsApp for review, with up to three rounds of revisions. Printing, and the final video, start only after you confirm the final proof.",
      "You are responsible for checking spelling, names, dates and details in the proof before confirming it.",
      `The PDF is ready within ${days(DELIVERY.pdf)} working days and the motion video within ${days(DELIVERY.video)} working days of payment. Printed cards are ready within ${days(DELIVERY.print)} working days of payment, then posted. These are estimates and may take longer if reviewing the proof or revisions takes time.`,
      "Delivery cost depends on the state. Delivery times are the courier’s estimate and may vary."
    ], "ul"),
    section("refund", "8. Bayaran balik", "8. Refunds",
      ["Semua bayaran adalah muktamad dan tidak dikembalikan, kecuali seperti yang dinyatakan dalam Polisi Bayaran Balik kami."],
      ["All payments are final and non-refundable, except as set out in our Refund Policy."]),
    section("guna", "9. Penggunaan yang dibenarkan", "9. Acceptable use",
      ["Jangan mengganggu atau cuba merosakkan perkhidmatan, mengakses data orang lain, menggunakan perkhidmatan secara automatik atau berlebihan, atau menyiarkan kandungan yang menyalahi undang-undang. Kami boleh mengehadkan, menggantung atau menarik balik kad atau akaun yang menyalahgunakan perkhidmatan."],
      ["Do not disrupt or try to damage the service, access other people’s data, use the service in an automated or excessive way, or publish unlawful content. We may limit, suspend or withdraw cards or accounts that misuse the service."]),
    section("sedia", "10. Ketersediaan dan had liabiliti", "10. Availability and liability",
      ["Kami berusaha agar perkhidmatan berjalan dengan baik, tetapi tidak menjamin ia bebas daripada gangguan atau ralat. Simpan salinan gambar dan teks asal anda. Setakat yang dibenarkan oleh undang-undang, kami tidak bertanggungjawab atas kerugian tidak langsung, dan jumlah tanggungjawab kami bagi sesuatu kad tidak melebihi jumlah yang anda bayar untuk kad itu.", rightsMS],
      ["We work to keep the service running well but do not promise it will be free of interruptions or errors. Keep copies of your original photos and text. To the extent the law allows, we are not liable for indirect loss, and our total liability for a card does not exceed what you paid for that card.", rightsEN]),
    section("ubah", "11. Undang-undang, perubahan dan hubungan", "11. Law, changes and contact",
      [`Terma ini ditadbir oleh undang-undang Malaysia. Kami boleh mengemas kini terma ini; tarikh terkini ditunjukkan di atas. Hubungi kami melalui ${contact}.`],
      [`These terms are governed by Malaysian law. We may update them; the latest date is shown above. Contact us at ${contact}.`])
  ]),

  refund: doc("Polisi Bayaran Balik", "Refund Policy",
    `Polisi ini terpakai kepada semua bayaran Warkah Kad yang diterima oleh ${BUSINESS.name}, untuk pakej kad digital, PDF, video gerak dan kad bercetak. Sila baca dengan teliti sebelum membuat bayaran. Ia dibaca bersama Terma & Syarat.`,
    `This policy applies to all Warkah Kad payments received by ${BUSINESS.name}, for digital card packages, PDFs, motion videos (Video gerak) and printed cards. Please read it carefully before paying. Read it with the Terms & Conditions.`, [
    section("tiada", "1. Tiada bayaran balik", "1. No refunds", [
      "Semua bayaran adalah muktamad dan tidak dikembalikan. Membina dan melihat pratonton kad adalah percuma, jadi semak kad anda dengan teliti sebelum membayar.",
      "Tiada bayaran balik bagi perubahan fikiran, majlis yang dibatalkan atau ditangguhkan, kad yang tidak digunakan, atau kesilapan ejaan, nama, tarikh dan butiran dalam kad atau draf yang telah anda sahkan. Pesanan PDF, video gerak dan kad bercetak tidak boleh dibatalkan selepas bayaran.",
      "PDF dan video gerak disediakan khas untuk anda. Kami menghantar draf melalui WhatsApp dengan sehingga tiga pusingan pindaan; video akhir dimuat turun dalam akaun anda selepas anda mengesahkan draf. Selepas draf disahkan, tiada bayaran balik, termasuk bagi pilihan lagu dan butiran dalam draf itu, dan pindaan selepas tiga pusingan tidak termasuk dalam harga.",
      "Jika tarikh atau butiran berubah, anda boleh mengubah kad dan menerbitkannya semula pada pautan yang sama tanpa bayaran tambahan."
    ], [
      "All payments are final and non-refundable. Building and previewing a card is free, so check your card carefully before paying.",
      "There are no refunds for a change of mind, a cancelled or postponed event, a card that goes unused, or mistakes in spelling, names, dates and details in a card or proof you confirmed. PDF, motion video and printed card orders cannot be cancelled after payment.",
      "PDFs and motion videos are made to order for you. We send a proof over WhatsApp with up to three rounds of revisions; the final video is downloaded from your account once you confirm the proof. Once the proof is confirmed there is no refund, including for the song choice and the details in that proof, and revisions beyond three rounds are not included in the price.",
      "If the date or details change, you can edit the card and publish it again at the same link at no extra cost."
    ]),
    section("pengecualian", "2. Pengecualian", "2. Exceptions", [
      "Bayaran berganda atau lebihan dipulangkan sepenuhnya selepas transaksi disahkan, tanpa caj pentadbiran.",
      "Jika pakej tidak aktif selepas bayaran disahkan, atau kad tidak dapat dibuka kerana masalah di pihak kami, kami akan membetulkannya atau memulangkan bayaran.",
      "Jika kami tidak dapat menyiapkan PDF atau video gerak yang telah dibayar, atau fail akhir tidak sepadan dengan draf yang anda sahkan, kami akan membetulkannya atau memulangkan bayaran.",
      "Jika kad bercetak tiba rosak, salah cetak berbanding draf yang disahkan atau tidak lengkap, hubungi kami dalam 7 hari selepas menerimanya dengan gambar kad dan bungkusan. Kami akan mencetak semula bahagian yang terjejas, atau memulangkan bayarannya jika cetakan semula tidak dapat dibuat.",
      "Polisi tiada bayaran balik ini tidak mengehadkan hak pengguna atau tanggungjawab kami yang tidak boleh diketepikan di bawah undang-undang Malaysia."
    ], [
      "Duplicate or excess payments are returned in full once the transactions are verified, with no administrative fee.",
      "If a package does not activate after payment is confirmed, or a card cannot be opened because of a problem on our side, we will fix it or refund the payment.",
      "If we cannot complete a PDF or motion video you paid for, or the final file does not match the proof you confirmed, we will fix it or refund the payment.",
      "If printed cards arrive damaged, misprinted against the confirmed proof or incomplete, contact us within 7 days of receiving them with photos of the cards and packaging. We will reprint the affected part, or refund it if a reprint cannot be made.",
      "This no-refund policy does not limit consumer rights or our obligations that cannot be excluded under Malaysian law."
    ], "ul"),
    section("mohon", "3. Cara memohon", "3. How to request",
      [`Hubungi ${contact} dalam 14 hari selepas bayaran (atau 7 hari selepas menerima kad bercetak). Berikan e-mel akaun, pautan kad, tarikh dan jumlah bayaran, rujukan transaksi CHIP serta penerangan masalah. Jangan hantar kata laluan bank atau kod log masuk.`],
      [`Contact ${contact} within 14 days of payment (or 7 days of receiving printed cards). Give the account email, card link, payment date and amount, CHIP transaction reference and a description of the issue. Never send bank passwords or sign-in codes.`]),
    section("proses", "4. Pemprosesan", "4. Processing",
      ["Kami menyasarkan keputusan dalam 3–5 hari bekerja selepas maklumat lengkap diterima. Bayaran balik yang diluluskan diproses dalam 7–14 hari bekerja kepada kaedah bayaran asal apabila boleh. Masa wang diterima bergantung pada bank atau penyedia bayaran."],
      ["We aim to decide within 3–5 working days after receiving complete information. Approved refunds are processed within 7–14 working days to the original payment method where possible. When the money arrives depends on the bank or payment provider."]),
    section("ubah", "5. Perubahan polisi", "5. Changes to this policy",
      ["Kami boleh mengemas kini polisi ini dari semasa ke semasa; tarikh terkini ditunjukkan di atas. Perubahan tidak menjejaskan bayaran yang dibuat sebelum tarikh itu."],
      ["We may update this policy from time to time; the latest date is shown above. Changes do not affect payments made before that date."]),
    section("hubungi", "6. Hubungi kami", "6. Contact us",
      [`Untuk sebarang pertanyaan atau jika anda tidak bersetuju dengan keputusan kami, hubungi ${contact}. Saluran aduan atau tribunal yang berkenaan di bawah undang-undang Malaysia tidak diketepikan.`],
      [`For any question, or if you disagree with our decision, contact ${contact}. Applicable complaint channels or tribunals under Malaysian law are not excluded.`])
  ])
};
