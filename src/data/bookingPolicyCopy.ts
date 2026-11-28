import type { Lang } from './i18n';

// Shared customer copy: payment remains a manually managed operations process.
const COPY: Record<Lang, { payment: string; cancellation: string; summary: string }> = {
  en: {
    payment: 'No card is charged when you send a booking request. We manually verify availability and price before confirming. Cash on pickup is the default. Cairo, Luxor and speedboat trips require a 10% deposit via a payment link sent manually by our team; the balance is paid in cash on pickup. Payment deadlines, follow-up and closing unpaid requests are handled manually.',
    cancellation: 'Cancellation and rescheduling are free up to 24 hours before the trip start time shown on your booking, with a refund of payments made except issued Marsa Alam marine park permits. No cancellation or rescheduling is accepted within the final 24 hours. If you cancel then, only amounts already paid are retained, whether a deposit or full payment. If you have paid nothing, no payment is due; no unpaid balance or additional charge is requested. Marsa Alam marine park permits are non-refundable once issued.',
    summary: 'Cash on pickup; 10% deposit for Cairo, Luxor and speedboat trips after manual confirmation.',
  },
  ar: {
    payment: 'لا تُخصم أي مبالغ من بطاقتك عند إرسال طلب الحجز. نراجع التوفر والسعر يدويًا قبل التأكيد. الدفع نقدًا عند الاستلام هو الافتراضي. تتطلب رحلات القاهرة والأقصر والسبيد بوت عربونًا 10% عبر رابط دفع يرسله فريقنا يدويًا؛ ويُدفع الباقي نقدًا عند الاستلام. تحديد مهلة الدفع ومتابعته وإغلاق الطلب غير المدفوع إجراءات يدوية.',
    cancellation: 'الإلغاء وتعديل الموعد مجانيان حتى 24 ساعة قبل موعد بداية الرحلة الموضح في حجزك، مع رد المبالغ المدفوعة باستثناء تصاريح المحمية البحرية لرحلات مرسى علم بعد إصدارها. لا يُقبل الإلغاء أو تعديل الموعد خلال آخر 24 ساعة. إذا ألغيت في هذه الفترة، يُحتفظ فقط بما دفعته بالفعل، سواء العربون أو كامل المبلغ. إذا لم تدفع شيئًا فلا يُطلب منك دفع أي مبلغ، ولا تُطالب بأي رصيد غير مدفوع أو رسوم إضافية. تصاريح المحمية البحرية لرحلات مرسى علم غير مستردة بعد إصدارها.',
    summary: 'الدفع نقدًا عند الاستلام؛ عربون 10% للقاهرة والأقصر والسبيد بوت بعد التأكيد اليدوي.',
  },
  de: {
    payment: 'Bei einer Buchungsanfrage wird Ihre Karte nicht belastet. Wir prüfen Verfügbarkeit und Preis manuell vor der Bestätigung. Barzahlung bei Abholung ist der Standard. Für Kairo, Luxor und Schnellboottouren ist eine Anzahlung von 10 % über einen von unserem Team manuell gesendeten Zahlungslink erforderlich; der Rest wird bei Abholung bar bezahlt. Zahlungsfristen, Nachverfolgung und das Schließen unbezahlter Anfragen werden manuell bearbeitet.',
    cancellation: 'Stornierung und Umbuchung sind bis 24 Stunden vor der auf Ihrer Buchung angegebenen Startzeit kostenlos; geleistete Zahlungen werden erstattet, ausgenommen bereits ausgestellte Meerespark-Genehmigungen für Marsa Alam. In den letzten 24 Stunden werden keine Stornierungen oder Umbuchungen angenommen. Wenn Sie dann stornieren, wird nur der bereits gezahlte Betrag einbehalten, ob Anzahlung oder Gesamtbetrag. Wenn Sie nichts bezahlt haben, ist nichts fällig; offene Restbeträge oder zusätzliche Gebühren werden nicht verlangt. Meerespark-Genehmigungen für Marsa Alam sind nach Ausstellung nicht erstattungsfähig.',
    summary: 'Barzahlung bei Abholung; 10 % Anzahlung für Kairo, Luxor und Schnellboottouren nach manueller Bestätigung.',
  },
  fr: {
    payment: 'Votre carte ne sera pas débitée lors de la demande. Nous vérifions manuellement la disponibilité et le prix avant confirmation. Le paiement en espèces à la prise en charge est la règle. Le Caire, Louxor et les sorties en bateau rapide nécessitent un acompte de 10 % via un lien envoyé manuellement par notre équipe ; le solde se règle en espèces à la prise en charge. Les délais, le suivi et la clôture des demandes impayées sont gérés manuellement.',
    cancellation: 'Annulation et modification gratuites jusqu’à 24 heures avant l’heure de départ indiquée dans votre réservation, avec remboursement des sommes versées sauf les permis du parc marin de Marsa Alam déjà émis. Aucune annulation ni modification n’est acceptée dans les dernières 24 heures. Si vous annulez alors, seules les sommes déjà versées sont conservées, acompte ou paiement intégral. Si vous n’avez rien payé, rien n’est dû ; aucun solde impayé ni supplément ne sera réclamé. Les permis du parc marin de Marsa Alam ne sont pas remboursables après émission.',
    summary: 'Espèces à la prise en charge ; acompte de 10 % pour Le Caire, Louxor et le bateau rapide après confirmation manuelle.',
  },
  es: {
    payment: 'No se carga la tarjeta al enviar una solicitud. Comprobamos manualmente la disponibilidad y el precio antes de confirmar. El pago habitual es en efectivo al recogerle. El Cairo, Lúxor y las excursiones en lancha rápida requieren un depósito del 10 % mediante un enlace enviado manualmente por nuestro equipo; el resto se paga en efectivo al recogerle. Los plazos, el seguimiento y el cierre de solicitudes sin pagar se gestionan manualmente.',
    cancellation: 'Cancelación y cambio de fecha gratuitos hasta 24 horas antes de la hora de inicio indicada en la reserva, con devolución de lo pagado salvo los permisos del parque marino de Marsa Alam ya emitidos. No se aceptan cancelaciones ni cambios en las últimas 24 horas. Si cancela entonces, solo se retiene lo ya pagado, sea depósito o pago completo. Si no ha pagado nada, no debe pagar nada; no se exige ningún saldo pendiente ni cargo adicional. Los permisos del parque marino de Marsa Alam no son reembolsables una vez emitidos.',
    summary: 'Efectivo al recogerle; depósito del 10 % para El Cairo, Lúxor y lancha rápida tras confirmación manual.',
  },
  it: {
    payment: 'Nessun addebito sulla carta quando invii una richiesta. Verifichiamo manualmente disponibilità e prezzo prima della conferma. Il pagamento abituale è in contanti al prelievo. Il Cairo, Luxor e le escursioni in motoscafo richiedono un acconto del 10 % tramite un link inviato manualmente dal nostro team; il saldo si paga in contanti al prelievo. Scadenze, solleciti e chiusura delle richieste non pagate sono gestiti manualmente.',
    cancellation: 'Cancellazione e cambio data gratuiti fino a 24 ore prima dell’orario di inizio indicato nella prenotazione, con rimborso dei pagamenti salvo i permessi del parco marino di Marsa Alam già emessi. Nelle ultime 24 ore non si accettano cancellazioni né cambi data. Se annulli in tale periodo, viene trattenuto solo quanto già pagato, acconto o importo totale. Se non hai pagato nulla, nulla è dovuto; non vengono richiesti saldi non pagati o costi aggiuntivi. I permessi del parco marino di Marsa Alam non sono rimborsabili dopo l’emissione.',
    summary: 'Contanti al prelievo; acconto del 10 % per Il Cairo, Luxor e motoscafo dopo conferma manuale.',
  },
  nl: {
    payment: 'Bij een boekingsaanvraag wordt uw kaart niet belast. Wij controleren beschikbaarheid en prijs handmatig vóór bevestiging. Contant betalen bij ophalen is standaard. Voor Caïro, Luxor en speedboottochten is 10% aanbetaling vereist via een link die ons team handmatig stuurt; de rest betaalt u contant bij ophalen. Betaaltermijnen, opvolging en het afsluiten van onbetaalde aanvragen worden handmatig beheerd.',
    cancellation: 'Gratis annuleren en omboeken tot 24 uur vóór de starttijd op uw boeking, met terugbetaling van betaalde bedragen behalve reeds afgegeven vergunningen voor het zeepark van Marsa Alam. In de laatste 24 uur worden geen annuleringen of omboekingen aanvaard. Annuleert u dan toch, dan wordt alleen het al betaalde bedrag ingehouden, aanbetaling of volledige betaling. Heeft u niets betaald, dan is niets verschuldigd; een onbetaald saldo of extra kosten worden niet gevraagd. Zeeparkvergunningen voor Marsa Alam zijn na afgifte niet restitueerbaar.',
    summary: 'Contant bij ophalen; 10% aanbetaling voor Caïro, Luxor en speedboot na handmatige bevestiging.',
  },
  pl: {
    payment: 'Przy wysłaniu zapytania karta nie jest obciążana. Przed potwierdzeniem ręcznie sprawdzamy dostępność i cenę. Standardem jest gotówka przy odbiorze. Kair, Luksor i rejsy motorówką wymagają zaliczki 10% przez link wysłany ręcznie przez nasz zespół; reszta jest płatna gotówką przy odbiorze. Terminy, przypomnienia i zamykanie nieopłaconych zapytań obsługujemy ręcznie.',
    cancellation: 'Bezpłatne anulowanie i zmiana terminu do 24 godzin przed godziną rozpoczęcia podaną w rezerwacji, ze zwrotem wpłat z wyjątkiem już wydanych pozwoleń do parku morskiego w Marsa Alam. W ostatnich 24 godzinach nie przyjmujemy anulowań ani zmian terminu. Przy anulowaniu w tym czasie zatrzymywane są wyłącznie już wpłacone kwoty, zaliczka lub całość. Jeśli nic nie zapłacono, nic nie jest należne; nie żądamy nieopłaconej reszty ani dodatkowych opłat. Pozwolenia do parku morskiego w Marsa Alam nie podlegają zwrotowi po wydaniu.',
    summary: 'Gotówka przy odbiorze; zaliczka 10% na Kair, Luksor i motorówkę po ręcznym potwierdzeniu.',
  },
  pt: {
    payment: 'Não debitamos o cartão ao enviar um pedido. Verificamos manualmente a disponibilidade e o preço antes de confirmar. O pagamento habitual é em dinheiro na recolha. Cairo, Luxor e passeios de lancha exigem um sinal de 10% por um link enviado manualmente pela equipa; o restante é pago em dinheiro na recolha. Prazos, acompanhamento e encerramento de pedidos não pagos são tratados manualmente.',
    cancellation: 'Cancelamento e alteração de data gratuitos até 24 horas antes da hora de início indicada na reserva, com reembolso do valor pago exceto licenças do parque marinho de Marsa Alam já emitidas. Nas últimas 24 horas não são aceites cancelamentos nem alterações. Se cancelar nesse período, retém-se apenas o valor já pago, seja o sinal ou o total. Se nada foi pago, nada é devido; não se exige saldo por pagar nem encargos adicionais. As licenças do parque marinho de Marsa Alam não são reembolsáveis após emissão.',
    summary: 'Dinheiro na recolha; sinal de 10% para Cairo, Luxor e lancha após confirmação manual.',
  },
  cs: {
    payment: 'Při odeslání žádosti se karta nezatěžuje. Před potvrzením ručně ověříme dostupnost a cenu. Standardem je hotovost při vyzvednutí. Káhira, Luxor a výlety rychločlunem vyžadují 10% zálohu přes odkaz, který náš tým pošle ručně; zbytek se platí hotově při vyzvednutí. Lhůty, připomínky a uzavírání nezaplacených žádostí řešíme ručně.',
    cancellation: 'Zrušení a změna termínu zdarma do 24 hodin před začátkem uvedeným v rezervaci, s vrácením plateb kromě již vydaných povolení do mořského parku Marsa Alam. V posledních 24 hodinách nepřijímáme zrušení ani změny termínu. Při zrušení v této době si ponecháme pouze již zaplacenou částku, zálohu nebo celou platbu. Pokud jste nic nezaplatili, nic nedlužíte; nepožadujeme nezaplacený zbytek ani další poplatek. Povolení do mořského parku Marsa Alam se po vydání nevrací.',
    summary: 'Hotovost při vyzvednutí; 10% záloha pro Káhiru, Luxor a rychločlun po ručním potvrzení.',
  },
  sv: {
    payment: 'Kortet debiteras inte när du skickar en bokningsförfrågan. Vi kontrollerar tillgänglighet och pris manuellt före bekräftelse. Kontant betalning vid upphämtning är standard. Kairo, Luxor och motorbåtsturer kräver 10 % handpenning via en länk som teamet skickar manuellt; resten betalas kontant vid upphämtning. Betalningsfrister, uppföljning och avslut av obetalda förfrågningar hanteras manuellt.',
    cancellation: 'Kostnadsfri avbokning och ombokning fram till 24 timmar före starttiden på bokningen, med återbetalning av inbetalda belopp utom redan utfärdade tillstånd till havsparken i Marsa Alam. Inga avbokningar eller ombokningar godtas under de sista 24 timmarna. Om du ändå avbokar behålls endast det redan betalda beloppet, handpenning eller hela betalningen. Har du inte betalat något är inget förfallet; obetalt saldo eller extra avgift krävs inte. Tillstånd till havsparken i Marsa Alam återbetalas inte efter utfärdandet.',
    summary: 'Kontant vid upphämtning; 10 % handpenning för Kairo, Luxor och motorbåt efter manuell bekräftelse.',
  },
  ro: {
    payment: 'Cardul nu este debitat când trimiteți o cerere. Verificăm manual disponibilitatea și prețul înainte de confirmare. Plata implicită este în numerar la preluare. Cairo, Luxor și excursiile cu barca rapidă necesită un avans de 10% printr-un link trimis manual de echipă; restul se achită în numerar la preluare. Termenele, urmărirea plății și închiderea cererilor neplătite sunt gestionate manual.',
    cancellation: 'Anulare și reprogramare gratuite până cu 24 de ore înaintea orei de început din rezervare, cu rambursarea plăților, exceptând permisele deja emise pentru parcul marin din Marsa Alam. În ultimele 24 de ore nu se acceptă anulări sau reprogramări. Dacă anulați atunci, se reține doar suma deja plătită, avans sau plată integrală. Dacă nu ați plătit nimic, nu datorați nimic; nu se solicită soldul neachitat sau costuri suplimentare. Permisele pentru parcul marin din Marsa Alam nu sunt rambursabile după emitere.',
    summary: 'Numerar la preluare; avans 10% pentru Cairo, Luxor și barcă rapidă după confirmarea manuală.',
  },
  ru: {
    payment: 'При отправке заявки карта не списывается. До подтверждения мы вручную проверяем наличие мест и цену. Обычно оплата наличными при посадке. Для Каира, Луксора и скоростного катера нужен аванс 10% по ссылке, которую команда отправляет вручную; остаток оплачивается наличными при посадке. Сроки, контроль оплаты и закрытие неоплаченных заявок ведутся вручную.',
    cancellation: 'Бесплатная отмена и перенос не позднее чем за 24 часа до указанного в бронировании времени начала, с возвратом уплаченного, кроме уже выданных разрешений в морской парк Марса-Алама. В последние 24 часа отмена и перенос не принимаются. При отмене в этот период удерживается только уже уплаченная сумма, аванс или полная оплата. Если вы ничего не платили, платить ничего не нужно; неоплаченный остаток и дополнительные сборы не требуются. Разрешения в морской парк Марса-Алама после выдачи невозвратны.',
    summary: 'Наличные при посадке; аванс 10% для Каира, Луксора и скоростного катера после ручного подтверждения.',
  },
  uk: {
    payment: 'Під час надсилання заявки кошти з картки не списуються. Перед підтвердженням вручну перевіряємо наявність місць і ціну. Зазвичай оплата готівкою під час посадки. Для Каїра, Луксора та швидкісного катера потрібен аванс 10% за посиланням, яке команда надсилає вручну; решта сплачується готівкою під час посадки. Строки, контроль оплати та закриття неоплачених заявок ведуться вручну.',
    cancellation: 'Безкоштовне скасування й перенесення не пізніше ніж за 24 години до зазначеного в бронюванні початку, з поверненням сплаченого, крім уже виданих дозволів до морського парку Марса-Алама. В останні 24 години скасування й перенесення не приймаються. Якщо скасуєте тоді, утримується лише вже сплачена сума, аванс або повна оплата. Якщо нічого не сплачено, нічого не належить до оплати; несплачений залишок і додаткові збори не вимагаються. Дозволи до морського парку Марса-Алама після видачі не повертаються.',
    summary: 'Готівка під час посадки; аванс 10% для Каїра, Луксора й швидкісного катера після ручного підтвердження.',
  },
  tr: {
    payment: 'Rezervasyon talebinde kartınızdan çekim yapılmaz. Onaydan önce müsaitliği ve fiyatı manuel kontrol ederiz. Standart ödeme, alınışta nakittir. Kahire, Luksor ve sürat teknesi turları için ekibin manuel gönderdiği bağlantıyla %10 ön ödeme gerekir; kalanı alınışta nakit ödenir. Süreler, ödeme takibi ve ödenmemiş taleplerin kapatılması manuel yönetilir.',
    cancellation: 'Rezervasyondaki başlangıç saatinden 24 saat öncesine kadar ücretsiz iptal ve tarih değişikliği yapılabilir; verilmiş Marsa Alam deniz parkı izinleri dışında ödemeler iade edilir. Son 24 saatte iptal veya tarih değişikliği kabul edilmez. Bu sürede iptal ederseniz yalnızca ön ödeme ya da tam ödeme olarak zaten ödediğiniz tutar tutulur. Hiç ödeme yapmadıysanız ödeme gerekmez; ödenmemiş bakiye veya ek ücret istenmez. Marsa Alam deniz parkı izinleri verildikten sonra iade edilmez.',
    summary: 'Alınışta nakit; manuel onaydan sonra Kahire, Luksor ve sürat teknesi için %10 ön ödeme.',
  },
  zh: {
    payment: '提交预订申请时不会扣款。我们会在确认前人工核实余位和价格。通常在接送时付现金。开罗、卢克索和快艇行程须通过团队人工发送的付款链接支付10%定金，余款在接送时付现金。付款期限、跟进及关闭未付款申请均由人工处理。',
    cancellation: '预订所示出发时间至少24小时前可免费取消或改期，并退还已付款项，但已签发的马萨阿拉姆海洋公园许可证除外。出发前最后24小时不接受取消或改期。如仍取消，仅保留已支付的定金或全款；未付款则无需支付，亦不会追收未付余额或额外费用。马萨阿拉姆海洋公园许可证一经签发不予退款。',
    summary: '接送时付现金；开罗、卢克索和快艇行程经人工确认后须付10%定金。',
  },
  ja: {
    payment: '予約リクエスト時にカードへの請求はありません。確定前に空き状況と料金を担当者が確認します。通常はお迎え時の現金払いです。カイロ、ルクソール、スピードボートのツアーでは、担当者が手動で送る決済リンクから10%の前金が必要で、残額はお迎え時に現金でお支払いください。支払期限、入金確認、未払いリクエストの終了はすべて手動で管理します。',
    cancellation: '予約に記載された開始時刻の24時間前までは無料でキャンセル・日程変更でき、発行済みのマルサ・アラム海洋公園許可証を除き、お支払い済みの金額を返金します。開始前24時間以内のキャンセル・変更は受け付けません。この期間にキャンセルした場合、前金または全額のうち、すでにお支払いいただいた金額のみ返金対象外となります。未払いの場合は支払い不要で、未払い残額や追加料金も請求しません。海洋公園許可証は発行後返金できません。',
    summary: 'お迎え時に現金払い。カイロ・ルクソール・スピードボートは担当者の確認後に10%の前金が必要です。',
  },
  ko: {
    payment: '예약 요청 시 카드에서 결제되지 않습니다. 확정 전에 담당자가 예약 가능 여부와 가격을 직접 확인합니다. 기본은 픽업 시 현금 결제입니다. 카이로, 룩소르, 스피드보트 투어는 팀이 직접 보내는 결제 링크로 10% 예약금을 내고 나머지는 픽업 시 현금으로 결제합니다. 결제 기한, 확인 및 미결제 요청 종료는 수동으로 처리합니다.',
    cancellation: '예약에 표시된 시작 시간 24시간 전까지 무료 취소 및 일정 변경이 가능하며, 이미 발급된 마르사 알람 해양공원 허가증 비용을 제외한 결제액은 환불됩니다. 시작 전 마지막 24시간에는 취소나 일정 변경을 받지 않습니다. 이때 취소하면 예약금 또는 전액 중 이미 낸 금액만 반환되지 않습니다. 아무것도 내지 않았다면 납부할 금액이 없으며, 미납 잔액이나 추가 요금도 청구하지 않습니다. 마르사 알람 해양공원 허가증은 발급 후 환불되지 않습니다.',
    summary: '픽업 시 현금 결제. 카이로·룩소르·스피드보트는 담당자 확인 후 10% 예약금이 필요합니다.',
  },
  no: {
    payment: 'Kortet belastes ikke når du sender en forespørsel. Vi kontrollerer tilgjengelighet og pris manuelt før bekreftelse. Kontant betaling ved henting er standard. Kairo, Luxor og hurtigbåtturer krever 10 % forskudd via en lenke teamet sender manuelt; resten betales kontant ved henting. Betalingsfrister, oppfølging og avslutning av ubetalte forespørsler håndteres manuelt.',
    cancellation: 'Gratis avbestilling og ombooking inntil 24 timer før starttiden på bestillingen, med refusjon av innbetalt beløp unntatt allerede utstedte tillatelser til havparken i Marsa Alam. Ingen avbestilling eller ombooking godtas de siste 24 timene. Avbestiller du da, beholdes bare beløpet som allerede er betalt, forskudd eller hele betalingen. Har du ikke betalt noe, skylder du ingenting; ubetalt restbeløp eller tilleggsgebyr kreves ikke. Tillatelser til havparken i Marsa Alam refunderes ikke etter utstedelse.',
    summary: 'Kontant ved henting; 10 % forskudd for Kairo, Luxor og hurtigbåt etter manuell bekreftelse.',
  },
  da: {
    payment: 'Kortet debiteres ikke, når du sender en forespørgsel. Vi kontrollerer ledighed og pris manuelt før bekræftelse. Kontant betaling ved afhentning er standard. Kairo, Luxor og speedbådsture kræver 10 % depositum via et link, teamet sender manuelt; resten betales kontant ved afhentning. Frister, betalingsopfølgning og lukning af ubetalte forespørgsler håndteres manuelt.',
    cancellation: 'Gratis afbestilling og ombooking indtil 24 timer før starttidspunktet på bookingen, med tilbagebetaling af indbetalte beløb undtagen allerede udstedte tilladelser til havparken i Marsa Alam. Ingen afbestilling eller ombooking accepteres i de sidste 24 timer. Afbestiller du da, beholdes kun det allerede betalte beløb, depositum eller hele betalingen. Har du ikke betalt noget, skylder du intet; ubetalt restbeløb eller ekstra gebyr kræves ikke. Tilladelser til havparken i Marsa Alam refunderes ikke efter udstedelse.',
    summary: 'Kontant ved afhentning; 10 % depositum for Kairo, Luxor og speedbåd efter manuel bekræftelse.',
  },
  fi: {
    payment: 'Korttia ei veloiteta varauspyyntöä lähetettäessä. Tarkistamme saatavuuden ja hinnan käsin ennen vahvistusta. Oletuksena maksetaan käteisellä noudettaessa. Kairon, Luxorin ja pikaveneen retkille tarvitaan 10 % ennakkomaksu tiimin käsin lähettämän maksulinkin kautta; loppu maksetaan käteisellä noudettaessa. Määräajat, maksujen seuranta ja maksamattomien pyyntöjen sulkeminen hoidetaan käsin.',
    cancellation: 'Maksuton peruutus ja ajanmuutos viimeistään 24 tuntia ennen varauksessa ilmoitettua alkamisaikaa. Maksetut summat palautetaan lukuun ottamatta jo myönnettyjä Marsa Alamin meripuiston lupia. Viimeisten 24 tunnin aikana peruutuksia tai muutoksia ei hyväksytä. Jos peruutat silloin, vain jo maksettu summa pidätetään, ennakko tai koko maksu. Jos et ole maksanut mitään, et ole velkaa; maksamatonta loppusummaa tai lisämaksua ei vaadita. Marsa Alamin meripuiston lupia ei hyvitetä myöntämisen jälkeen.',
    summary: 'Käteinen noudettaessa; Kairo, Luxor ja pikavene vaativat 10 % ennakkomaksun käsin tehdyn vahvistuksen jälkeen.',
  },
  hu: {
    payment: 'A kérelem elküldésekor nem terheljük meg a kártyát. A visszaigazolás előtt kézzel ellenőrizzük a szabad helyeket és az árat. Alapesetben készpénzzel fizet az induláskori felvételnél. Kairó, Luxor és motorcsónakos túrák esetén 10% előleg szükséges a csapat által kézzel küldött fizetési linken; a többi készpénzzel fizetendő a felvételnél. A határidőket, a fizetés követését és a ki nem fizetett kérelmek lezárását kézzel kezeljük.',
    cancellation: 'Ingyenes lemondás és időpontmódosítás a foglalásban szereplő kezdési idő előtt legalább 24 órával, a befizetések visszatérítésével, kivéve a már kiállított Marsa Alam tengeri parki engedélyeket. Az utolsó 24 órában lemondást és módosítást nem fogadunk el. Ha ekkor mondja le, csak a már befizetett összeget tartjuk meg, előleget vagy teljes díjat. Ha nem fizetett, nem tartozik semmivel; ki nem fizetett hátralékot vagy további díjat nem kérünk. A tengeri parki engedélyek kiállítás után nem visszatéríthetők.',
    summary: 'Készpénz a felvételnél; Kairó, Luxor és motorcsónak esetén 10% előleg kézi visszaigazolás után.',
  },
  el: {
    payment: 'Η κάρτα δεν χρεώνεται κατά την αποστολή αιτήματος. Ελέγχουμε χειροκίνητα διαθεσιμότητα και τιμή πριν από την επιβεβαίωση. Συνήθως πληρώνετε μετρητά στην παραλαβή. Κάιρο, Λούξορ και εκδρομές με ταχύπλοο απαιτούν προκαταβολή 10% μέσω συνδέσμου που στέλνει χειροκίνητα η ομάδα· το υπόλοιπο πληρώνεται μετρητά στην παραλαβή. Προθεσμίες, παρακολούθηση και κλείσιμο ανεξόφλητων αιτημάτων γίνονται χειροκίνητα.',
    cancellation: 'Δωρεάν ακύρωση και αλλαγή ημερομηνίας έως 24 ώρες πριν από την ώρα έναρξης της κράτησης, με επιστροφή πληρωμών εκτός ήδη εκδοθεισών αδειών θαλάσσιου πάρκου Μάρσα Αλάμ. Στις τελευταίες 24 ώρες δεν γίνονται δεκτές ακυρώσεις ή αλλαγές. Αν ακυρώσετε τότε, παρακρατούνται μόνο όσα ήδη πληρώσατε, προκαταβολή ή ολόκληρο ποσό. Αν δεν πληρώσατε τίποτα, δεν οφείλετε τίποτα· δεν ζητείται ανεξόφλητο υπόλοιπο ή πρόσθετη χρέωση. Οι άδειες θαλάσσιου πάρκου Μάρσα Αλάμ δεν επιστρέφονται μετά την έκδοση.',
    summary: 'Μετρητά στην παραλαβή· προκαταβολή 10% για Κάιρο, Λούξορ και ταχύπλοο μετά από χειροκίνητη επιβεβαίωση.',
  },
  hi: {
    payment: 'बुकिंग अनुरोध भेजते समय कार्ड से शुल्क नहीं लिया जाता। पुष्टि से पहले हमारी टीम उपलब्धता और कीमत की स्वयं जाँच करती है। सामान्य भुगतान पिकअप पर नकद है। काहिरा, लक्सर और स्पीडबोट यात्राओं के लिए टीम द्वारा स्वयं भेजे गए भुगतान लिंक से 10% अग्रिम देना होगा; बाकी पिकअप पर नकद देय है। भुगतान की समयसीमा, अनुवर्ती कार्रवाई और अवैतनिक अनुरोध बंद करना टीम स्वयं संभालती है।',
    cancellation: 'बुकिंग पर दिए गए प्रारंभ समय से कम से कम 24 घंटे पहले रद्दीकरण और तारीख बदलना निःशुल्क है, और पहले से जारी मार्सा आलम समुद्री पार्क परमिट को छोड़कर भुगतान वापस मिलता है। अंतिम 24 घंटों में रद्दीकरण या तारीख बदलना स्वीकार नहीं है। तब रद्द करने पर केवल पहले से चुकाई राशि, अग्रिम या पूरा भुगतान, रखी जाती है। कुछ नहीं चुकाया है तो कुछ देय नहीं; बकाया शेष या अतिरिक्त शुल्क नहीं माँगा जाता। मार्सा आलम समुद्री पार्क परमिट जारी होने के बाद वापस नहीं किए जाते।',
    summary: 'पिकअप पर नकद; टीम की पुष्टि के बाद काहिरा, लक्सर और स्पीडबोट के लिए 10% अग्रिम।',
  },
};

function pickCopy(key: 'payment' | 'cancellation' | 'summary'): Record<Lang, string> {
  return Object.fromEntries(Object.entries(COPY).map(([lang, copy]) => [lang, copy[key]])) as Record<Lang, string>;
}

export const PAYMENT_POLICY_COPY = pickCopy('payment');
export const CANCELLATION_POLICY_COPY = pickCopy('cancellation');
export const PAYMENT_SUMMARY_COPY = pickCopy('summary');

export const CANCELLATION_SUMMARY_COPY: Record<Lang, string> = {
  en: 'Free cancellation until 24h before departure, except issued Marsa Alam permits. Final 24h: no cancellation or rescheduling; only payments already made are retained, with no unpaid balance or extra charge due.',
  ar: 'إلغاء مجاني حتى 24 ساعة قبل البداية، باستثناء تصاريح مرسى علم الصادرة. آخر 24 ساعة: لا إلغاء أو تعديل موعد؛ يُحتفظ فقط بما دُفع، دون مطالبة برصيد غير مدفوع أو رسوم إضافية.',
  de: 'Kostenlos stornieren bis 24 Std. vor Beginn, außer ausgestellten Marsa-Alam-Genehmigungen. Letzte 24 Std.: keine Stornierung oder Umbuchung; nur geleistete Zahlungen werden einbehalten, ohne offene Restbeträge oder Zusatzgebühren.',
  fr: 'Annulation gratuite jusqu’à 24 h avant le départ, sauf permis de Marsa Alam déjà émis. Dernières 24 h : ni annulation ni modification ; seules les sommes versées sont conservées, sans solde impayé ni supplément exigible.',
  es: 'Cancelación gratis hasta 24 h antes del inicio, salvo permisos de Marsa Alam ya emitidos. Últimas 24 h: sin cancelación ni cambios; solo se retiene lo ya pagado, sin saldo pendiente ni cargos adicionales.',
  it: 'Cancellazione gratis fino a 24 ore prima, salvo permessi di Marsa Alam già emessi. Ultime 24 ore: nessuna cancellazione o modifica; si trattiene solo quanto già pagato, senza saldo residuo o costi aggiuntivi dovuti.',
  nl: 'Gratis annuleren tot 24 uur voor vertrek, behalve afgegeven Marsa-Alam-vergunningen. Laatste 24 uur: geen annulering of omboeking; alleen al betaalde bedragen worden ingehouden, zonder openstaand saldo of extra kosten.',
  pl: 'Bezpłatne anulowanie do 24 h przed startem, poza wydanymi pozwoleniami Marsa Alam. Ostatnie 24 h: bez anulowania i zmian; zatrzymujemy tylko wpłacone kwoty, bez żądania pozostałego salda lub dodatkowych opłat.',
  pt: 'Cancelamento grátis até 24 h antes, exceto licenças de Marsa Alam já emitidas. Últimas 24 h: sem cancelamento nem alteração; retém-se apenas o já pago, sem saldo pendente ou encargos adicionais devidos.',
  cs: 'Zrušení zdarma do 24 h před začátkem, kromě vydaných povolení Marsa Alam. Posledních 24 h: bez zrušení či změn; ponecháme jen již zaplacenou částku, bez nároku na nezaplacený zbytek nebo další poplatek.',
  sv: 'Gratis avbokning till 24 h före start, utom utfärdade Marsa-Alam-tillstånd. Sista 24 h: ingen av- eller ombokning; endast redan betalda belopp behålls, utan krav på obetalt saldo eller extra avgift.',
  ro: 'Anulare gratuită până cu 24 h înainte, exceptând permisele Marsa Alam emise. Ultimele 24 h: fără anulare sau reprogramare; reținem doar ce s-a plătit, fără sold neachitat sau cost suplimentar datorat.',
  ru: 'Бесплатная отмена за 24 ч до начала, кроме выданных разрешений Марса-Алама. Последние 24 ч: без отмены и переноса; удерживается только уже уплаченное, без требования неоплаченного остатка или доплаты.',
  uk: 'Безкоштовне скасування за 24 год до початку, крім виданих дозволів Марса-Алама. Останні 24 год: без скасування й перенесення; утримується лише сплачене, без вимоги несплаченого залишку чи доплати.',
  tr: 'Başlangıçtan 24 saat öncesine kadar ücretsiz iptal; verilmiş Marsa Alam izinleri hariç. Son 24 saat: iptal veya değişiklik yok; yalnızca ödenmiş tutar tutulur, ödenmemiş bakiye veya ek ücret istenmez.',
  zh: '出发至少24小时前免费取消，已签发的马萨阿拉姆许可证除外。最后24小时不接受取消或改期；仅保留已付款，不追收未付余额或额外费用。',
  ja: '開始24時間前まで取消無料（発行済みマルサ・アラム許可証を除く）。最後の24時間は取消・変更不可。支払済み金額のみ返金不可で、未払残額や追加料金は請求しません。',
  ko: '시작 24시간 전까지 무료 취소(발급된 마르사 알람 허가증 제외). 마지막 24시간은 취소·변경 불가. 이미 낸 금액만 반환되지 않으며 미납 잔액이나 추가 요금은 청구하지 않습니다.',
  no: 'Gratis avbestilling til 24 t før start, unntatt utstedte Marsa-Alam-tillatelser. Siste 24 t: ingen avbestilling eller ombooking; bare innbetalt beløp beholdes, uten krav om ubetalt rest eller ekstra gebyr.',
  da: 'Gratis afbestilling indtil 24 t før start, undtagen udstedte Marsa-Alam-tilladelser. Sidste 24 t: ingen afbestilling eller ombooking; kun indbetalte beløb beholdes, uden krav om ubetalt rest eller ekstra gebyr.',
  fi: 'Maksuton peruutus 24 h ennen alkua, paitsi myönnetyt Marsa Alamin luvat. Viimeiset 24 h: ei peruutusta tai muutosta; vain jo maksettu pidätetään, eikä maksamatonta loppusummaa tai lisämaksua vaadita.',
  hu: 'Ingyenes lemondás kezdés előtt 24 óráig, kivéve a kiadott Marsa Alam engedélyeket. Utolsó 24 óra: nincs lemondás vagy módosítás; csak a befizetett összeg marad nálunk, hátralékot vagy további díjat nem kérünk.',
  el: 'Δωρεάν ακύρωση έως 24 ώρες πριν, εκτός αδειών Μάρσα Αλάμ που εκδόθηκαν. Τελευταίες 24 ώρες: χωρίς ακύρωση ή αλλαγή· κρατείται μόνο το ήδη πληρωμένο, χωρίς απαίτηση ανεξόφλητου υπολοίπου ή επιπλέον χρέωσης.',
  hi: 'शुरू होने से 24 घंटे पहले तक मुफ्त रद्दीकरण, जारी मार्सा आलम परमिट को छोड़कर। अंतिम 24 घंटे: रद्दीकरण या बदलाव नहीं; केवल चुकाई राशि रखी जाती है, बकाया शेष या अतिरिक्त शुल्क नहीं माँगा जाता।',
};
