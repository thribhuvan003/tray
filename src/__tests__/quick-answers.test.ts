import { describe, expect, it } from "vitest";
import { quickAnswer } from "@/components/landing/quick-answers";

describe("quickAnswer", () => {
  it.each([
    ["how do refunds work", /5 minutes/],
    ["refund kaise milega", /UPI/],
    ["can i get my money back if the stall cancels?", /refunded/],
    ["how much does it cost", /commission/],
    ["How do I get paid?", /your own UPI/],
    ["do customers need an app", /web menu/],
    ["how do i start", /menu with prices/],
    ["where is my order", /can’t see orders/],
    ["what is this", /QR/],
    ["hi", /Ask me/],
  ])("answers %s", (question, expected) => {
    expect(quickAnswer(question)).toMatch(expected);
  });

  it("leaves other questions to the model", () => {
    expect(quickAnswer("does it work in Kannada")).toBeNull();
  });
});
