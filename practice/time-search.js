'use strict';

(() => {
  const results = el('searchResults');
  const message = el('searchMessage');
  const external = el('externalSearch');
  let request;

  el('searchForm').onsubmit = async event => {
    event.preventDefault();
    request?.abort();
    results.replaceChildren();
    const query = el('videoQuery').value.trim();
    external.hidden = !query;
    if (!query) {
      message.textContent = 'Enter a song, artist, or lesson.';
      return;
    }
    external.href = 'https://www.youtube.com/results?' + new URLSearchParams({search_query:query});
    const key = el('searchKey').value.trim();
    if (!key) {
      el('searchSetup').open = true;
      message.textContent = 'Enter a key to see results here, or open YouTube and paste a video link back into Time Machine.';
      return;
    }
    const current = new AbortController();
    request = current;
    message.textContent = 'Searching YouTube…';
    const params = new URLSearchParams({
      part:'snippet', type:'video', videoEmbeddable:'true', videoSyndicated:'true',
      maxResults:'8', q:query
    });
    try {
      const response = await fetch('https://www.googleapis.com/youtube/v3/search?' + params, {
        headers:{'X-Goog-Api-Key':key}, signal:current.signal
      });
      const data = await response.json();
      if (current.signal.aborted) return;
      if (!response.ok) {
        const quota = data.error?.errors?.some(e => ['quotaExceeded','dailyLimitExceeded','rateLimitExceeded'].includes(e.reason));
        message.textContent = quota ? 'YouTube’s search limit was reached. Try later or open the results on YouTube.' :
          'YouTube declined the search. Check that the key allows YouTube Data API v3 on this site.';
        return;
      }
      for (const item of data.items || []) {
        const id = item.id?.videoId;
        if (!/^[\w-]{11}$/.test(id || '') || item.snippet?.liveBroadcastContent === 'live') continue;
        const title = item.snippet.title;
        const button = document.createElement('button');
        button.textContent = title;
        const channel = document.createElement('small');
        channel.textContent = item.snippet.channelTitle;
        button.append(channel);
        button.onclick = () => {
          load('https://www.youtube.com/watch?v=' + id, {filename:title, name:title, notes:''});
          el('library').value = '';
          el('videoSearch').open = false;
          el('videoSearch').querySelector('summary').focus();
        };
        results.append(button);
      }
      message.textContent = results.childElementCount ? 'Choose a video to load it.' : 'No playable results. Try a different search.';
    } catch {
      if (!current.signal.aborted) message.textContent = 'Could not reach YouTube search. Try again or open the results on YouTube.';
    }
  };
})();
