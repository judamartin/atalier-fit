/** Sends exactly image1 and image2, and returns the composed image. */
export async function requestTryOn(person: File, garment: File, signal: AbortSignal): Promise<Blob> {
  const body = new FormData();
  body.append("image1", person);
  body.append("image2", garment);

  let res: Response;
  try {
    res = await fetch("/api/try-on", { method: "POST", body, signal });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new Error("Could not reach the studio. Check your connection and try again.");
  }

  if (!res.ok) throw new Error(await errorMessage(res));

  try {
    return await res.blob();
  } catch (err) {
    if (signal.aborted) throw err;
    throw new Error("The connection dropped before the image finished loading. Try again.");
  }
}

async function errorMessage(res: Response): Promise<string> {
  // The platform can answer before our route does, with a body that is not JSON.
  const data = await res.json().catch(() => null);
  const message = data?.error?.message;
  if (typeof message === "string") return message;
  if (res.status === 413) return "These images are too large to send. Try smaller ones.";
  if (res.status === 504) return "The generation took too long and was stopped. Try again.";
  return `The studio could not complete this request (status ${res.status}). Try again.`;
}
