import pRetry, { AbortError } from 'p-retry';

async function fetchRandomNumber() {
  const response = await fetch('http://www.randomnumberapi.com/api/v1.0/random?min=1&max=1000&count=1');

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();
  return data[0];
}

async function checkPricingAvailability() {
  const randomNumber = await fetchRandomNumber();

  console.log(`[Pricing Service] Random number: ${randomNumber}`);

  if (randomNumber < 40) {
    const statusCode = randomNumber < 20 ? 429 : 503;
    console.log(`[Pricing Service] Simulating ${statusCode} error`);
    throw new Error(`Pricing service error: ${statusCode}`);
  }

  console.log('[Pricing Service] Success! Returning pricing data');
  return {
    markup: 1.1,
    taxRate: 0.2,
  };
}

function calculateDelayWithJitter(attemptNumber) {
  const baseDelay = Math.min(200 * Math.pow(2, attemptNumber - 1), 2000);
  const jitter = baseDelay * (Math.random() - 0.5);
  const finalDelay = Math.min(baseDelay + jitter, 2000);
  console.log(`[Retry] Attempt ${attemptNumber}: waiting ${Math.round(finalDelay)}ms`);
  return finalDelay;
}

export async function getPricingData() {
  try {
    const result = await pRetry(
      async (attemptCount) => {
        console.log(`[Pricing Service] Attempt ${attemptCount} of 5`);

        try {
          const data = await checkPricingAvailability();
          return data;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';

          if (errorMessage.includes('429') || errorMessage.includes('503') || errorMessage.includes('500')) {
            console.log(`[Pricing Service] Retriable error: ${errorMessage}`);
            throw error;
          }

          console.log(`[Pricing Service] Non-retriable error: ${errorMessage}`);
          throw new AbortError(errorMessage);
        }
      },
      {
        retries: 4,
        minTimeout: 200,
        maxTimeout: 2000,
        factor: 2,
        randomize: true,
        onFailedAttempt: async (error) => {
          console.log(`[Retry] Attempt ${error.attemptNumber} failed. ${error.retriesLeft} retries left.`);
          if (error.retriesLeft > 0) {
            const delay = calculateDelayWithJitter(error.attemptNumber);
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        },
      }
    );

    return result;
  } catch (error) {
    console.error('[Pricing Service] All retries exhausted. Pricing unavailable.');
    throw new Error('pricing_unavailable');
  }
}

export function calculateFinalPrice(baseCost, pricingData) {
  const finalPrice = baseCost * pricingData.markup * (1 + pricingData.taxRate);
  return Math.round(finalPrice * 100) / 100;
}


