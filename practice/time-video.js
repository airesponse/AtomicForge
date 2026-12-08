'use strict';

function videoLink(input) {
  const url = new URL(input);
  if (!['https:', 'http:'].includes(url.protocol)) throw Error('Enter an HTTP or HTTPS video link.');
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  let id;
  if (host === 'youtu.be') id = parts[0];
  else if (['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)) {
    id = parts[0] === 'watch' ? url.searchParams.get('v') :
      ['shorts','embed','live','v'].includes(parts[0]) ? parts[1] : '';
  } else return {url:url.href};
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id || '')) throw Error('Paste a link to an individual YouTube video.');
  return {url:'https://www.youtube.com/watch?v=' + id, id};
}

let youtubeAPI;
function getYouTubeAPI() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youtubeAPI) youtubeAPI = new Promise((resolve,reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      youtubeAPI = null;
      reject(Error('YouTube could not load. Check your connection and try again.'));
    };
    const timeout = setTimeout(fail,15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(timeout); resolve(window.YT); };
    script.onerror = fail;
    script.src = 'https://www.youtube.com/iframe_api';
    document.head.append(script);
  });
  return youtubeAPI;
}

function youtubeMedia(id, events) {
  let player, disposed = false, pendingSeek = null, poll, timeout;
  const mount = document.createElement('div');
  el('screen').append(mount);
  const media = {
    get duration() { return player?.getDuration?.() || 0; },
    get currentTime() { return player?.getCurrentTime?.() || 0; },
    set currentTime(t) {
      pendingSeek = {time:t, until:performance.now()+2000};
      player.seekTo(t,true);
    },
    get seeking() {
      if (pendingSeek && (Math.abs(this.currentTime-pendingSeek.time)<.2 || performance.now()>pendingSeek.until)) pendingSeek=null;
      return !!pendingSeek;
    },
    get ended() { return player?.getPlayerState?.() === 0; },
    get playbackRate() { return player?.getPlaybackRate?.() || 1; },
    set playbackRate(rate) { player.setPlaybackRate(rate); },
    get rates() { return player?.getAvailablePlaybackRates?.() || []; },
    play() { player.playVideo(); },
    pause() { player?.pauseVideo?.(); },
    dispose() { disposed=true; clearInterval(poll); clearTimeout(timeout); player?.destroy(); mount.remove(); }
  };
  getYouTubeAPI().then(YT => {
    if (disposed) return;
    timeout=setTimeout(()=>events.error('The YouTube player did not respond. Reload the link or choose another video.'),20000);
    player = new YT.Player(mount,{
      videoId:id, playerVars:{playsinline:1, origin:location.origin},
      events:{
        onReady() {
          if (disposed) return;
          clearTimeout(timeout);
          const check = () => {
            if (!disposed && media.duration > .12) { clearInterval(poll); events.ready(); }
          };
          poll=setInterval(check,200);
          events.status('Press Play in the video if needed to load its timeline.');
          check();
        },
        onStateChange(e) { if (!disposed) events.state(e.data); },
        onPlaybackRateChange(e) { if (!disposed) events.rate(e.data); },
        onAutoplayBlocked() { if (!disposed) events.blocked(); },
        onError() { clearInterval(poll); clearTimeout(timeout); if (!disposed) events.error('YouTube could not play this video here. Try another embeddable video.'); }
      }
    });
  }).catch(error => { if (!disposed) events.error(error.message); });
  return media;
}
