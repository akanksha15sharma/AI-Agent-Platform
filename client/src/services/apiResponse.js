export async function readApiResponse(response) {
  if (response.status === 204) return null;
  try {
    const data = await response.json();
    if (response.ok && (data === null || typeof data !== 'object')) throw new Error('Invalid JSON shape');
    return data;
  }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    if (response.ok) throw new Error('The server returned an unreadable response. Refresh saved data before retrying.');
    // Proxies can send HTML errors. Use the API service's safe fallback message.
    return null;
  }
}
