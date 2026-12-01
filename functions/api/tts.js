// functions/api/tts.js
export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const text = (url.searchParams.get('q') || '').trim().slice(0, 150);

  if (!text) {
    return new Response('Missing q parameter', { status: 400 });
  }

  const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=id&client=tw-ob&q=${encodeURIComponent(text)}`;

  const res = await fetch(googleTtsUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0'
    }
  });

  if (!res.ok) {
    return new Response('TTS upstream error', { status: 502 });
  }

  const audioBuffer = await res.arrayBuffer();
  return new Response(audioBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400'
    }
  });
}
