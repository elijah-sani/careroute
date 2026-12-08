/**
 * Fetch with exponential backoff retry.
 * Retries on network failures or transient server errors (500, 502, 503, 504).
 */
export async function fetchWithBackoff(
  url: string,
  options: RequestInit,
  retries = 3,
  delay = 1000
): Promise<Response> {
  if (options.method && !["GET", "HEAD"].includes(options.method.toUpperCase())) return fetch(url, options);
  try {
    const response = await fetch(url, options);
    if (
      !response.ok &&
      [500, 502, 503, 504].includes(response.status) &&
      retries > 0
    ) {
      throw new Error(`Transient server error: ${response.status}`);
    }
    return response;
  } catch (error) {
    if (retries === 0) throw error;
    await new Promise((resolve) => setTimeout(resolve, delay));
    return fetchWithBackoff(url, options, retries - 1, delay * 2);
  }
}
