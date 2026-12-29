/** Answers the helper gives at once, without the model. The first match wins. */
const topics: { match: RegExp; answer: string }[] = [
  {
    match: /\b(my order|track|order status)\b/i,
    answer:
      "I can’t see orders. Open your order page to follow it, or ask at the counter with your order number.",
  },
  {
    match: /\b(refund\w*|cancel\w*|money back|wapas)\b/i,
    answer:
      "Customers can cancel within 5 minutes if cooking hasn’t started. Razorpay payments are refunded automatically. If they paid the stall’s UPI directly, the stall sends the money back from its own UPI app.",
  },
  {
    match: /\b(price|pricing|cost\w*|fees?|charges?|commission|free|cut|how much|kitna)\b/i,
    answer:
      "Tray does not charge a commission on orders. With direct UPI the customer’s payment goes straight to you. If you choose Razorpay, it may charge its own fees.",
  },
  {
    match: /\b(install|download|play ?store|(?<!upi )apps?)\b/i,
    answer: "No app is needed. Your QR opens a web menu on the customer’s phone.",
  },
  {
    match: /\b(get paid|pay\w*|upi|razorpay|gpay|phonepe|paytm)\b/i,
    answer:
      "Customers pay your own UPI directly. You check the credit in your UPI app and confirm it in Tray before cooking. Razorpay checkout is there if you don’t want to check by hand.",
  },
  {
    match: /\b(kitchen|screen|tablet|cook\w*)\b/i,
    answer:
      "The kitchen board shows which orders to start and mark ready. A small stall can skip it and run everything from the counter.",
  },
  {
    match: /\b(internet|offline|wi-?fi|network)\b/i,
    answer: "You and your customers both need an internet connection.",
  },
  {
    match: /\b(pick ?up|collect\w*|otp|code)\b/i,
    answer:
      "When the food is ready the customer gets a four-digit code. They show it at the counter and take their order.",
  },
  {
    match: /\b(start\w*|set ?up|sign ?up|register|join|begin)\b/i,
    answer:
      "Press “Set up my stall”. You need an account, your menu with prices, and a way to be paid.",
  },
  {
    match: /\b(demo|try|test)\b/i,
    answer: "Open the customer, kitchen or owner demo on this page. No sign-in, and nobody is charged.",
  },
  {
    match: /\b(queue|counter)\b/i,
    answer:
      "In a queue, people wait to order and then wait again for the food. With Tray they wait wherever they like, and your counter only handles pickups.",
  },
  {
    match: /\b(what is (this|tray)|what does|what.s tray|how does (it|this|tray) work|how it works|about tray)\b/i,
    answer:
      "Tray takes food orders by QR. Customers scan your code, order and pay on their phone, and come to the counter when the food is ready.",
  },
  {
    match: /^\s*(hi|hello|hey|namaste)\b/i,
    answer: "Hi! Ask me about orders, payments, refunds or setting up your stall.",
  },
];

export function quickAnswer(question: string) {
  return topics.find(({ match }) => match.test(question))?.answer ?? null;
}

export const helperFacts = topics.map(({ answer }) => `- ${answer}`).join("\n");
