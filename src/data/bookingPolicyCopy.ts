import type { Lang } from './i18n';

// Shared customer copy: settled Wasla policy (owner-approved).
// Cancellation: free up to 24 hours before the trip start time shown on the booking;
// within 24 hours the full trip price is charged. Marsa Alam marine park permits are
// non-refundable once issued. Payment: cash on pickup is the standard; a payment link
// is sent only on request. For some trips (Cairo, Luxor, speedboat) a small advance may
// be requested via a manually sent payment link as a note only, never a condition for booking.
const COPY: Record<Lang, { payment: string; cancellation: string; summary: string }> = {
  en: {
    payment: 'Wasla Travel does not charge your card when you submit a booking request. Once our Operations Desk confirms your seats and pickup timing, you pay in cash on pickup. If you would rather pay in advance, just ask us and we will send you a payment link. For some trips, such as the Cairo, Luxor and speedboat trips, we may ask for a small advance payment via a payment link we send you manually; this is never a condition for booking.',
    cancellation: 'Free cancellation up to 24 hours before the trip start time shown on your booking. Cancellations within 24 hours of the start time are charged at the full trip price. On the Marsa Alam trips, marine park permits are arranged in advance and are not refundable once issued.',
    summary: 'Nothing to pay today. Cash on pickup.',
  },
  ar: {
    payment: 'لا تقوم وصلة ترافيل بخصم أي مبلغ من بطاقتك عند إرسال طلب الحجز. بعد تأكيد المقاعد وموعد الاستلام مع فريق العمليات، تدفع كاش عند الاستلام من الفندق. وإذا كنت تفضل الدفع مقدماً، فقط اطلب منا وسنرسل لك رابط دفع. وفي بعض الرحلات، مثل رحلات القاهرة والأقصر والسبيد بوت، قد نطلب مبلغًا مقدمًا صغيرًا عبر رابط دفع نرسله لك يدويًا؛ وهذا مجرد تنويه، وليس شرطًا لتأكيد الحجز أبدًا.',
    cancellation: 'إلغاء مجاني حتى 24 ساعة قبل موعد بداية الرحلة المكتوب في حجزك. الإلغاء خلال آخر 24 ساعة قبل البداية يُحسب بسعر الرحلة الكامل. في رحلات مرسى علم، تصاريح المحمية البحرية تُجهَّز مقدمًا ولا تُسترد بعد إصدارها.',
    summary: 'لا دفع اليوم. الدفع كاش عند الاستلام.',
  },
  de: {
    payment: 'Wasla Travel belastet Ihre Karte bei der Anfrage nicht. Nach Bestätigung durch unser Team zahlen Sie bar bei Abholung. Wenn Sie lieber im Voraus zahlen, fragen Sie uns einfach und wir senden Ihnen einen Zahlungslink. Bei einigen Touren, etwa Kairo, Luxor und Schnellboottouren, bitten wir Sie gegebenenfalls um eine kleine Anzahlung über einen Zahlungslink, den wir Ihnen manuell senden; dies ist niemals eine Bedingung für die Buchung.',
    cancellation: 'Kostenlose Stornierung bis 24 Stunden vor der auf Ihrer Buchung angegebenen Startzeit der Tour. Bei einer Stornierung innerhalb von 24 Stunden vor der Startzeit wird der volle Tourpreis berechnet. Bei den Touren nach Marsa Alam gilt: Genehmigungen für den Meerespark werden im Voraus beschafft und sind nach Ausstellung nicht erstattungsfähig.',
    summary: 'Heute nichts zu bezahlen. Barzahlung bei Abholung.',
  },
  fr: {
    payment: 'Votre carte ne sera pas débitée lors de la demande. Nous vérifions manuellement la disponibilité et le prix avant confirmation. Le paiement en espèces à la prise en charge est la règle. Si vous préférez payer à l’avance, demandez-le-nous simplement et nous vous enverrons un lien de paiement. Pour certaines excursions, comme Le Caire, Louxor et les sorties en bateau rapide, nous pouvons vous demander un petit acompte via un lien de paiement que nous vous envoyons manuellement ; ce n’est jamais une condition pour votre réservation.',
    cancellation: 'Annulation gratuite jusqu’à 24 heures avant l’heure de début de l’excursion indiquée sur votre réservation. Toute annulation dans les 24 heures précédant le début est facturée au prix total de l’excursion. Pour les excursions à Marsa Alam, les permis du parc marin sont organisés à l’avance et ne sont pas remboursables une fois émis.',
    summary: 'Rien à payer aujourd’hui. Espèces à la prise en charge.',
  },
  es: {
    payment: 'No se carga la tarjeta al enviar una solicitud. Comprobamos manualmente la disponibilidad y el precio antes de confirmar. El pago habitual es en efectivo al recogerle. Si prefiere pagar por adelantado, solo tiene que pedírnoslo y le enviaremos un enlace de pago. En algunas excursiones, como El Cairo, Lúxor y la lancha rápida, es posible que le pidamos un pequeño anticipo mediante un enlace de pago que le enviamos manualmente; nunca es una condición para su reserva.',
    cancellation: 'Cancelación gratuita hasta 24 horas antes de la hora de inicio de la excursión indicada en su reserva. Las cancelaciones dentro de las 24 horas previas al inicio se cobran al precio completo de la excursión. En las excursiones a Marsa Alam, los permisos del parque marino se gestionan con antelación y no son reembolsables una vez emitidos.',
    summary: 'Hoy no pagas nada. Efectivo al recogerle.',
  },
  it: {
    payment: 'Nessun addebito sulla carta quando invii una richiesta. Verifichiamo manualmente disponibilità e prezzo prima della conferma. Il pagamento abituale è in contanti al prelievo. Se preferisci pagare in anticipo, chiedicelo e ti invieremo un link di pagamento. Per alcune escursioni, come Il Cairo, Luxor e il motoscafo, potremmo chiederti un piccolo acconto tramite un link di pagamento che ti inviamo manualmente; non è mai una condizione per la prenotazione.',
    cancellation: 'Cancellazione gratuita fino a 24 ore prima dell’orario di inizio dell’escursione indicato sulla prenotazione. Le cancellazioni entro 24 ore dall’inizio sono addebitate al prezzo intero dell’escursione. Per le escursioni a Marsa Alam, i permessi per il parco marino vengono organizzati in anticipo e non sono rimborsabili una volta emessi.',
    summary: 'Oggi non paghi nulla. Contanti al prelievo.',
  },
  nl: {
    payment: 'Bij een boekingsaanvraag wordt uw kaart niet belast. Wij controleren beschikbaarheid en prijs handmatig vóór bevestiging. Contant betalen bij ophalen is standaard. Betaalt u liever vooraf, vraag het ons en wij sturen u een betaallink. Voor sommige tochten, zoals Caïro, Luxor en speedboottochten, kunnen wij u om een kleine aanbetaling vragen via een betaallink die wij u handmatig sturen; dit is nooit een voorwaarde voor uw boeking.',
    cancellation: 'Gratis annuleren tot 24 uur voor de starttijd van de tour die op uw boeking staat. Bij annulering binnen 24 uur voor de start wordt de volledige tourprijs in rekening gebracht. Voor de tours naar Marsa Alam geldt: vergunningen voor het marine park worden vooraf geregeld en zijn na afgifte niet restitueerbaar.',
    summary: 'Vandaag niets betalen. Contant bij ophalen.',
  },
  pl: {
    payment: 'Przy wysłaniu zapytania karta nie jest obciążana. Przed potwierdzeniem ręcznie sprawdzamy dostępność i cenę. Standardem jest gotówka przy odbiorze. Jeśli wolisz zapłacić z góry, po prostu nas poproś, a wyślemy Ci link do płatności. W przypadku niektórych wycieczek, takich jak Kair, Luksor i rejsy motorówką, możemy poprosić o niewielką zaliczkę przez link do płatności, który wyślemy ręcznie; nigdy nie jest to warunek rezerwacji.',
    cancellation: 'Bezpłatna anulacja do 24 godzin przed godziną rozpoczęcia wycieczki podaną w rezerwacji. Anulacja w ciągu 24 godzin przed rozpoczęciem wiąże się z opłatą w wysokości pełnej ceny wycieczki. W przypadku wycieczek do Marsa Alam pozwolenia do parku morskiego są załatwiane z wyprzedzeniem i po wydaniu nie podlegają zwrotowi.',
    summary: 'Dziś nic nie płacisz. Gotówka przy odbiorze.',
  },
  pt: {
    payment: 'Não debitamos o cartão ao enviar um pedido. Verificamos manualmente a disponibilidade e o preço antes de confirmar. O pagamento habitual é em dinheiro na recolha. Se preferir pagar antecipadamente, basta pedir-nos e enviamos-lhe um link de pagamento. Em alguns passeios, como Cairo, Luxor e lancha, poderemos pedir um pequeno sinal através de um link de pagamento que lhe enviamos manualmente; nunca é uma condição para a sua reserva.',
    cancellation: 'Cancelamento gratuito até 24 horas antes da hora de início da excursão indicada na sua reserva. Cancelamentos dentro das 24 horas anteriores ao início são cobrados pelo preço total da excursão. Nas excursões para Marsa Alam, as licenças do parque marinho são tratadas com antecedência e não são reembolsáveis após a emissão.',
    summary: 'Hoje não paga nada. Dinheiro na recolha.',
  },
  cs: {
    payment: 'Při odeslání žádosti se karta nezatěžuje. Před potvrzením ručně ověříme dostupnost a cenu. Standardem je hotovost při vyzvednutí. Pokud chcete platit předem, stačí nás požádat a pošleme vám platební odkaz. U některých výletů, jako je Káhira, Luxor a výlety rychločlunem, vás můžeme požádat o malou zálohu přes platební odkaz, který vám pošleme ručně; nikdy to není podmínkou rezervace.',
    cancellation: 'Bezplatné zrušení do 24 hodin před časem zahájení výletu uvedeným ve vaší rezervaci. Při zrušení do 24 hodin před zahájením se účtuje plná cena výletu. U výletů do Marsa Alam platí: povolení do mořského parku se zajišťují předem a po vydání je nelze refundovat.',
    summary: 'Dnes nic neplatíte. Hotovost při vyzvednutí.',
  },
  sv: {
    payment: 'Kortet debiteras inte när du skickar en bokningsförfrågan. Vi kontrollerar tillgänglighet och pris manuellt före bekräftelse. Kontant betalning vid upphämtning är standard. Om du hellre betalar i förväg, fråga oss så skickar vi en betalningslänk. För vissa turer, som Kairo, Luxor och motorbåtsturer, kan vi be om en liten handpenning via en betalningslänk som vi skickar manuellt; det är aldrig ett villkor för din bokning.',
    cancellation: 'Gratis avbokning fram till 24 timmar före turens starttid som anges på din bokning. Vid avbokning inom 24 timmar före start debiteras fullt turpris. För turer till Marsa Alam gäller: tillstånd för havsparken ordnas i förväg och återbetalas inte efter utfärdande.',
    summary: 'Inget att betala idag. Kontant vid upphämtning.',
  },
  ro: {
    payment: 'Cardul nu este debitat când trimiteți o cerere. Verificăm manual disponibilitatea și prețul înainte de confirmare. Plata implicită este în numerar la preluare. Dacă preferați să plătiți în avans, cereți-ne și vă trimitem un link de plată. Pentru unele excursii, precum Cairo, Luxor și barca rapidă, este posibil să vă cerem un mic avans printr-un link de plată pe care vi-l trimitem manual; nu este niciodată o condiție pentru rezervare.',
    cancellation: 'Anulare gratuită până cu 24 de ore înainte de ora de începere a excursiei indicată în rezervarea dumneavoastră. Anulările efectuate în ultimele 24 de ore înainte de începere se taxează la prețul integral al excursiei. Pentru excursiile la Marsa Alam, permisele pentru parcul marin sunt aranjate în avans și nu sunt rambursabile după emitere.',
    summary: 'Astăzi nu plătiți nimic. Numerar la preluare.',
  },
  ru: {
    payment: 'При отправке заявки карта не списывается. До подтверждения мы вручную проверяем наличие мест и цену. Обычно оплата наличными при посадке. Если вы предпочитаете оплатить заранее, просто попросите нас, и мы пришлём ссылку для оплаты. Для некоторых поездок, таких как Каир, Луксор и скоростной катер, мы можем попросить небольшой аванс по ссылке, которую отправим вручную; это никогда не является условием бронирования.',
    cancellation: 'Бесплатная отмена не позднее чем за 24 часа до времени начала экскурсии, указанного в вашем бронировании. При отмене менее чем за 24 часа до начала взимается полная стоимость экскурсии. Для поездок в Марса-Алам разрешения в морской парк оформляются заранее и после выдачи возврату не подлежат.',
    summary: 'Сегодня платить не нужно. Наличные при посадке.',
  },
  uk: {
    payment: 'Під час надсилання заявки кошти з картки не списуються. Перед підтвердженням вручну перевіряємо наявність місць і ціну. Зазвичай оплата готівкою під час посадки. Якщо ви хочете оплатити заздалегідь, просто попросіть нас, і ми надішлемо посилання для оплати. Для деяких поїздок, як-от Каїр, Луксор та швидкісний катер, ми можемо попросити невеликий аванс за посиланням, яке надішлемо вручну; це ніколи не є умовою бронювання.',
    cancellation: 'Безкоштовне скасування не пізніше ніж за 24 години до часу початку екскурсії, зазначеного у вашому бронюванні. У разі скасування менш ніж за 24 години до початку стягується повна вартість екскурсії. Для поїздок до Марса-Алама дозволи в морський парк оформлюються заздалегідь і після видачі поверненню не підлягають.',
    summary: 'Сьогодні платити не потрібно. Готівка під час посадки.',
  },
  tr: {
    payment: 'Rezervasyon talebinde kartınızdan çekim yapılmaz. Onaydan önce müsaitliği ve fiyatı manuel kontrol ederiz. Standart ödeme, alınışta nakittir. Önceden ödemeyi tercih ederseniz bize sormanız yeterli, size bir ödeme bağlantısı göndeririz. Kahire, Luksor ve sürat teknesi gibi bazı turlarda, manuel olarak gönderdiğimiz bir ödeme bağlantısıyla küçük bir ön ödeme isteyebiliriz; bu, rezervasyon için asla bir koşul değildir.',
    cancellation: 'Rezervasyonunuzda gösterilen tur başlangıç saatinden 24 saat öncesine kadar ücretsiz iptal. Başlangıca 24 saatten az kala yapılan iptallerde turun tam ücreti alınır. Marsa Alam turlarında deniz parkı izinleri önceden düzenlenir ve düzenlendikten sonra iade edilmez.',
    summary: 'Bugün ödeme yok. Alınışta nakit.',
  },
  zh: {
    payment: '提交预订申请时不会扣款。我们会在确认前人工核实余位和价格。通常在接送时付现金。如果您想提前付款，只需告诉我们，我们会向您发送付款链接。对于某些行程，如开罗、卢克索和快艇行程，我们可能会通过人工发送的付款链接请您支付一小笔预付款；这绝不是预订的条件。',
    cancellation: '在预订上显示的行程开始时间前24小时可免费取消。在开始前24小时内取消将收取行程全价。前往马萨阿拉姆的行程，海洋公园许可证会提前办理，一旦签发不予退款。',
    summary: '今天无需付款。接送时付现金。',
  },
  ja: {
    payment: '予約リクエスト時にカードへの請求はありません。確定前に空き状況と料金を担当者が確認します。通常はお迎え時の現金払いです。事前のお支払いをご希望の場合は、お申し出いただければ決済リンクをお送りします。カイロ、ルクソール、スピードボートなどの一部のツアーでは、担当者が手動で送る決済リンクから少額の前金をお願いする場合がありますが、予約の条件ではありません。',
    cancellation: 'ご予約に記載されたツアー開始時刻の24時間前まで無料でキャンセルできます。開始時刻まで24時間を切ってのキャンセルは、ツアー料金の全額が請求されます。マルサ・アラムのツアーでは、海洋公園の許可証は事前に手配され、発行後の返金はできません。',
    summary: '本日のお支払いは不要です。お迎え時に現金払い。',
  },
  ko: {
    payment: '예약 요청 시 카드에서 결제되지 않습니다. 확정 전에 담당자가 예약 가능 여부와 가격을 직접 확인합니다. 기본은 픽업 시 현금 결제입니다. 미리 결제하고 싶으시면 요청해 주세요. 결제 링크를 보내드립니다. 카이로, 룩소르, 스피드보트 투어 등 일부 투어에서는 담당자가 직접 보내는 결제 링크로 소액의 예약금을 요청할 수 있지만, 이는 예약의 조건이 아닙니다.',
    cancellation: '예약에 표시된 투어 시작 시간 24시간 전까지 무료 취소가 가능합니다. 시작 시간 24시간 이내에 취소하면 투어 요금 전액이 청구됩니다. 마르사 알람 투어의 경우 해양공원 허가증은 사전에 준비되며 발급 후에는 환불되지 않습니다.',
    summary: '오늘은 결제할 금액이 없습니다. 픽업 시 현금 결제.',
  },
  no: {
    payment: 'Kortet belastes ikke når du sender en forespørsel. Vi kontrollerer tilgjengelighet og pris manuelt før bekreftelse. Kontant betaling ved henting er standard. Hvis du heller vil betale på forhånd, bare spør oss, så sender vi deg en betalingslenke. For enkelte turer, som Kairo, Luxor og hurtigbåtturer, kan vi be om et lite forskudd via en betalingslenke vi sender manuelt; det er aldri en betingelse for bestillingen.',
    cancellation: 'Gratis avbestilling inntil 24 timer før turens starttid som står på bestillingen din. Ved avbestilling innen 24 timer før start belastes full turpris. For turer til Marsa Alam gjelder: tillatelser til havparken ordnes på forhånd og refunderes ikke etter utstedelse.',
    summary: 'Ingenting å betale i dag. Kontant ved henting.',
  },
  da: {
    payment: 'Kortet debiteres ikke, når du sender en forespørgsel. Vi kontrollerer ledighed og pris manuelt før bekræftelse. Kontant betaling ved afhentning er standard. Hvis du hellere vil betale på forhånd, så spørg os bare, og vi sender dig et betalingslink. For nogle ture, såsom Kairo, Luxor og speedbådsture, kan vi bede om et lille depositum via et betalingslink, vi sender manuelt; det er aldrig en betingelse for din booking.',
    cancellation: 'Gratis afbestilling indtil 24 timer før turens starttidspunkt, som fremgår af din booking. Ved afbestilling inden for 24 timer før start opkræves den fulde pris for turen. For ture til Marsa Alam gælder: tilladelser til havparken arrangeres på forhånd og refunderes ikke, når de er udstedt.',
    summary: 'Intet at betale i dag. Kontant ved afhentning.',
  },
  fi: {
    payment: 'Korttia ei veloiteta varauspyyntöä lähetettäessä. Tarkistamme saatavuuden ja hinnan käsin ennen vahvistusta. Oletuksena maksetaan käteisellä noudettaessa. Jos maksat mieluummin etukäteen, pyydä meiltä, niin lähetämme maksulinkin. Joillakin retkillä, kuten Kairon, Luxorin ja pikaveneen retkillä, saatamme pyytää pientä ennakkomaksua käsin lähetettävän maksulinkin kautta; se ei ole koskaan varauksen ehto.',
    cancellation: 'Ilmainen peruutus viimeistään 24 tuntia ennen varauksessasi näkyvää retken alkamisaikaa. Jos peruutus tehdään alle 24 tuntia ennen alkamista, veloitetaan retken täysi hinta. Marsa Alamin retkillä meripuiston luvat järjestetään etukäteen, eikä niitä hyvitetä myöntämisen jälkeen.',
    summary: 'Ei maksettavaa tänään. Käteinen noudettaessa.',
  },
  hu: {
    payment: 'A kérelem elküldésekor nem terheljük meg a kártyát. A visszaigazolás előtt kézzel ellenőrizzük a szabad helyeket és az árat. Alapesetben készpénzzel fizet az induláskori felvételnél. Ha inkább előre fizetne, csak kérje tőlünk, és küldünk egy fizetési linket. Egyes túrák, például Kairó, Luxor és a motorcsónakos túrák esetén előfordulhat, hogy kis előleget kérünk egy kézzel küldött fizetési linken keresztül; ez soha nem feltétele a foglalásnak.',
    cancellation: 'Ingyenes lemondás a foglalásán szereplő indulási időpont előtt 24 órával. Az indulás előtti 24 órán belüli lemondás esetén a túra teljes ára kerül felszámításra. A Marsa Alam túrák esetében a tengeri park engedélyeket előre intézzük, és kiállításuk után nem visszatéríthetők.',
    summary: 'Ma nem kell fizetnie. Készpénz a felvételnél.',
  },
  el: {
    payment: 'Η κάρτα δεν χρεώνεται κατά την αποστολή αιτήματος. Ελέγχουμε χειροκίνητα διαθεσιμότητα και τιμή πριν από την επιβεβαίωση. Συνήθως πληρώνετε μετρητά στην παραλαβή. Αν προτιμάτε να πληρώσετε εκ των προτέρων, απλώς ζητήστε το μας και θα σας στείλουμε σύνδεσμο πληρωμής. Για ορισμένες εκδρομές, όπως Κάιρο, Λούξορ και εκδρομές με ταχύπλοο, ενδέχεται να ζητήσουμε μια μικρή προκαταβολή μέσω συνδέσμου πληρωμής που στέλνουμε χειροκίνητα· δεν αποτελεί ποτέ προϋπόθεση για την κράτηση.',
    cancellation: 'Δωρεάν ακύρωση έως 24 ώρες πριν από την ώρα έναρξης της εκδρομής που αναγράφεται στην κράτησή σας. Για ακυρώσεις εντός 24 ωρών πριν από την έναρξη χρεώνεται η πλήρης τιμή της εκδρομής. Για τις εκδρομές στη Μάρσα Αλάμ: οι άδειες για το θαλάσσιο πάρκο εκδίδονται εκ των προτέρων και δεν επιστρέφονται μετά την έκδοσή τους.',
    summary: 'Τίποτα για πληρωμή σήμερα. Μετρητά στην παραλαβή.',
  },
  hi: {
    payment: 'बुकिंग अनुरोध भेजते समय कार्ड से शुल्क नहीं लिया जाता। पुष्टि से पहले हमारी टीम उपलब्धता और कीमत की स्वयं जाँच करती है। सामान्य भुगतान पिकअप पर नकद है। यदि आप पहले से भुगतान करना चाहें, तो बस हमसे कहें और हम आपको भुगतान लिंक भेज देंगे। कुछ यात्राओं, जैसे काहिरा, लक्सर और स्पीडबोट, के लिए हम स्वयं भेजे गए भुगतान लिंक से छोटा अग्रिम मांग सकते हैं; यह बुकिंग की शर्त कभी नहीं है।',
    cancellation: 'आपकी बुकिंग पर दिखाए गए ट्रिप शुरू होने के समय से 24 घंटे पहले तक मुफ़्त रद्दीकरण। शुरू होने से 24 घंटे के भीतर रद्द करने पर ट्रिप की पूरी कीमत ली जाएगी। मार्सा आलम ट्रिप्स पर, समुद्री पार्क परमिट पहले से व्यवस्थित किए जाते हैं और जारी होने के बाद वापस नहीं किए जाते।',
    summary: 'आज कुछ नहीं देना है। पिकअप पर नकद।',
  },
};

function pickCopy(key: 'payment' | 'cancellation' | 'summary'): Record<Lang, string> {
  return Object.fromEntries(Object.entries(COPY).map(([lang, copy]) => [lang, copy[key]])) as Record<Lang, string>;
}

export const PAYMENT_POLICY_COPY = pickCopy('payment');
export const CANCELLATION_POLICY_COPY = pickCopy('cancellation');
export const PAYMENT_SUMMARY_COPY = pickCopy('summary');

export const CANCELLATION_SUMMARY_COPY: Record<Lang, string> = {
  en: 'Free cancellation up to 24 hours before the trip start time shown on your booking. Cancellations within 24 hours of the start time are charged at the full trip price.',
  ar: 'إلغاء مجاني حتى 24 ساعة قبل موعد بداية الرحلة المكتوب في حجزك. الإلغاء خلال آخر 24 ساعة قبل البداية يُحسب بسعر الرحلة الكامل.',
  de: 'Kostenlose Stornierung bis 24 Stunden vor der auf Ihrer Buchung angegebenen Startzeit der Tour. Bei einer Stornierung innerhalb von 24 Stunden vor der Startzeit wird der volle Tourpreis berechnet.',
  fr: 'Annulation gratuite jusqu’à 24 heures avant l’heure de début de l’excursion indiquée sur votre réservation. Toute annulation dans les 24 heures précédant le début est facturée au prix total de l’excursion.',
  es: 'Cancelación gratuita hasta 24 horas antes de la hora de inicio de la excursión indicada en su reserva. Las cancelaciones dentro de las 24 horas previas al inicio se cobran al precio completo de la excursión.',
  it: 'Cancellazione gratuita fino a 24 ore prima dell’orario di inizio dell’escursione indicato sulla prenotazione. Le cancellazioni entro 24 ore dall’inizio sono addebitate al prezzo intero dell’escursione.',
  nl: 'Gratis annuleren tot 24 uur voor de starttijd van de tour die op uw boeking staat. Bij annulering binnen 24 uur voor de start wordt de volledige tourprijs in rekening gebracht.',
  pl: 'Bezpłatna anulacja do 24 godzin przed godziną rozpoczęcia wycieczki podaną w rezerwacji. Anulacja w ciągu 24 godzin przed rozpoczęciem wiąże się z opłatą w wysokości pełnej ceny wycieczki.',
  pt: 'Cancelamento gratuito até 24 horas antes da hora de início da excursão indicada na sua reserva. Cancelamentos dentro das 24 horas anteriores ao início são cobrados pelo preço total da excursão.',
  cs: 'Bezplatné zrušení do 24 hodin před časem zahájení výletu uvedeným ve vaší rezervaci. Při zrušení do 24 hodin před zahájením se účtuje plná cena výletu.',
  sv: 'Gratis avbokning fram till 24 timmar före turens starttid som anges på din bokning. Vid avbokning inom 24 timmar före start debiteras fullt turpris.',
  ro: 'Anulare gratuită până cu 24 de ore înainte de ora de începere a excursiei indicată în rezervarea dumneavoastră. Anulările efectuate în ultimele 24 de ore înainte de începere se taxează la prețul integral al excursiei.',
  ru: 'Бесплатная отмена не позднее чем за 24 часа до времени начала экскурсии, указанного в вашем бронировании. При отмене менее чем за 24 часа до начала взимается полная стоимость экскурсии.',
  uk: 'Безкоштовне скасування не пізніше ніж за 24 години до часу початку екскурсії, зазначеного у вашому бронюванні. У разі скасування менш ніж за 24 години до початку стягується повна вартість екскурсії.',
  tr: 'Rezervasyonunuzda gösterilen tur başlangıç saatinden 24 saat öncesine kadar ücretsiz iptal. Başlangıca 24 saatten az kala yapılan iptallerde turun tam ücreti alınır.',
  zh: '在预订上显示的行程开始时间前24小时可免费取消。在开始前24小时内取消将收取行程全价。',
  ja: 'ご予約に記載されたツアー開始時刻の24時間前まで無料でキャンセルできます。開始時刻まで24時間を切ってのキャンセルは、ツアー料金の全額が請求されます。',
  ko: '예약에 표시된 투어 시작 시간 24시간 전까지 무료 취소가 가능합니다. 시작 시간 24시간 이내에 취소하면 투어 요금 전액이 청구됩니다.',
  no: 'Gratis avbestilling inntil 24 timer før turens starttid som står på bestillingen din. Ved avbestilling innen 24 timer før start belastes full turpris.',
  da: 'Gratis afbestilling indtil 24 timer før turens starttidspunkt, som fremgår af din booking. Ved afbestilling inden for 24 timer før start opkræves den fulde pris for turen.',
  fi: 'Ilmainen peruutus viimeistään 24 tuntia ennen varauksessasi näkyvää retken alkamisaikaa. Jos peruutus tehdään alle 24 tuntia ennen alkamista, veloitetaan retken täysi hinta.',
  hu: 'Ingyenes lemondás a foglalásán szereplő indulási időpont előtt 24 órával. Az indulás előtti 24 órán belüli lemondás esetén a túra teljes ára kerül felszámításra.',
  el: 'Δωρεάν ακύρωση έως 24 ώρες πριν από την ώρα έναρξης της εκδρομής που αναγράφεται στην κράτησή σας. Για ακυρώσεις εντός 24 ωρών πριν από την έναρξη χρεώνεται η πλήρης τιμή της εκδρομής.',
  hi: 'आपकी बुकिंग पर दिखाए गए ट्रिप शुरू होने के समय से 24 घंटे पहले तक मुफ़्त रद्दीकरण। शुरू होने से 24 घंटे के भीतर रद्द करने पर ट्रिप की पूरी कीमत ली जाएगी।',
};

// Booking-box short line (expert-approved split, 2026-12-01): both halves of the rule in
// one line, full text stays in the FAQ, the legal modal and the confirmation email.
export const CANCELLATION_BOX_COPY: Record<Lang, string> = {
  en: 'Free cancellation until 24 hours before the trip. After that, the full trip price applies.',
  ar: 'إلغاء مجاني حتى 24 ساعة قبل الرحلة. بعد كده يُحسب سعر الرحلة الكامل.',
  de: 'Kostenlose Stornierung bis 24 Stunden vor der Tour. Danach wird der volle Tourpreis berechnet.',
  fr: 'Annulation gratuite jusqu’à 24 heures avant l’excursion. Ensuite, le prix total de l’excursion s’applique.',
  es: 'Cancelación gratuita hasta 24 horas antes de la excursión. Después se aplica el precio completo.',
  it: 'Cancellazione gratuita fino a 24 ore prima dell’escursione. Dopo, si applica il prezzo intero.',
  nl: 'Gratis annuleren tot 24 uur voor de tour. Daarna geldt de volledige tourprijs.',
  pl: 'Bezpłatna anulacja do 24 godzin przed wycieczką. Potem obowiązuje pełna cena wycieczki.',
  pt: 'Cancelamento gratuito até 24 horas antes do passeio. Depois aplica-se o preço total.',
  cs: 'Bezplatné zrušení do 24 hodin před výletem. Poté platí plná cena výletu.',
  sv: 'Gratis avbokning fram till 24 timmar före turen. Därefter gäller fullt turpris.',
  ro: 'Anulare gratuită până cu 24 de ore înainte de excursie. După aceea se aplică prețul integral.',
  ru: 'Бесплатная отмена не позднее чем за 24 часа до экскурсии. Позже взимается полная стоимость.',
  uk: 'Безкоштовне скасування не пізніше ніж за 24 години до екскурсії. Пізніше стягується повна вартість.',
  tr: 'Turdan 24 saat öncesine kadar ücretsiz iptal. Sonrasında turun tam ücreti uygulanır.',
  zh: '行程开始前24小时可免费取消。此后将收取行程全价。',
  ja: 'ツアー開始の24時間前まで無料でキャンセルできます。それ以降はツアー料金の全額が適用されます。',
  ko: '투어 시작 24시간 전까지 무료 취소가 가능합니다. 이후에는 투어 요금 전액이 적용됩니다.',
  no: 'Gratis avbestilling inntil 24 timer før turen. Etter det gjelder full turpris.',
  da: 'Gratis afbestilling indtil 24 timer før turen. Derefter gælder den fulde turpris.',
  fi: 'Ilmainen peruutus viimeistään 24 tuntia ennen retkeä. Sen jälkeen veloitetaan retken täysi hinta.',
  hu: 'Ingyenes lemondás a túra előtt 24 órával. Utána a túra teljes ára érvényes.',
  el: 'Δωρεάν ακύρωση έως 24 ώρες πριν από την εκδρομή. Μετά ισχύει η πλήρης τιμή της εκδρομής.',
  hi: 'ट्रिप से 24 घंटे पहले तक मुफ़्त रद्दीकरण। उसके बाद ट्रिप की पूरी कीमत लागू होगी।',
};

// Rendered in the booking box ONLY on the two Marsa Alam trips.
export const MARSA_PERMIT_BOX_COPY: Record<Lang, string> = {
  en: 'Park permits are non-refundable once issued.',
  ar: 'تصاريح المحمية البحرية غير مستردة بعد إصدارها.',
  de: 'Parkgenehmigungen sind nach Ausstellung nicht erstattungsfähig.',
  fr: 'Les permis du parc marin ne sont pas remboursables une fois émis.',
  es: 'Los permisos del parque marino no son reembolsables una vez emitidos.',
  it: 'I permessi del parco marino non sono rimborsabili dopo l’emissione.',
  nl: 'Vergunningen voor het zeepark zijn na afgifte niet restitueerbaar.',
  pl: 'Pozwolenia do parku morskiego nie podlegają zwrotowi po wydaniu.',
  pt: 'As licenças do parque marinho não são reembolsáveis após a emissão.',
  cs: 'Povolení do mořského parku se po vydání nevrací.',
  sv: 'Tillstånd för havsparken återbetalas inte efter utfärdande.',
  ro: 'Permisele pentru parcul marin nu sunt rambursabile după emitere.',
  ru: 'Разрешения в морской парк после выдачи возврату не подлежат.',
  uk: 'Дозволи в морський парк після видачі поверненню не підлягають.',
  tr: 'Deniz parkı izinleri düzenlendikten sonra iade edilmez.',
  zh: '海洋公园许可证一经签发，不予退款。',
  ja: '海洋公園の許可証は発行後の返金はできません。',
  ko: '해양 공원 허가증은 발급 후 환불이 불가능합니다.',
  no: 'Tillatelser til havparken refunderes ikke etter utstedelse.',
  da: 'Tilladelser til havparken refunderes ikke efter udstedelse.',
  fi: 'Meripuiston lupia ei hyvitetä myöntämisen jälkeen.',
  hu: 'A tengeri park engedélyei kiállítás után nem visszatéríthetők.',
  el: 'Οι άδειες του θαλάσσιου πάρκου δεν επιστρέφονται μετά την έκδοσή τους.',
  hi: 'समुद्री पार्क परमिट जारी होने के बाद वापस नहीं होते।',
};

export const CANCELLATION_POLICY_LINK_COPY: Record<Lang, string> = {
  en: 'Cancellation policy',
  ar: 'سياسة الإلغاء',
  de: 'Stornobedingungen',
  fr: 'Politique d’annulation',
  es: 'Política de cancelación',
  it: 'Politica di cancellazione',
  nl: 'Annuleringsbeleid',
  pl: 'Zasady anulacji',
  pt: 'Política de cancelamento',
  cs: 'Podmínky zrušení',
  sv: 'Avbokningsvillkor',
  ro: 'Politica de anulare',
  ru: 'Условия отмены',
  uk: 'Умови скасування',
  tr: 'İptal politikası',
  zh: '取消政策',
  ja: 'キャンセルポリシー',
  ko: '취소 정책',
  no: 'Avbestillingsvilkår',
  da: 'Afbestillingsbetingelser',
  fi: 'Peruutusehdot',
  hu: 'Lemondási feltételek',
  el: 'Πολιτική ακύρωσης',
  hi: 'रद्दीकरण नीति',
};
