import {
  ICON_GRID,
  ICON_HAPTICS,
  ICON_LINK,
  ICON_PAUSE,
  ICON_PLAY,
  ICON_RETRY,
  ICON_SETTINGS,
  ICON_SHARE,
  ICON_SOUND_ON,
  ICON_STAR,
  ICON_TROPHY,
} from './icons';

export function buildShellTemplate(): string {
  return `
    <div class="stage-wrap">
      <canvas class="game-canvas" aria-label="BOUNCE Playfield"></canvas>

      <header class="hud-top" data-hud-bar>
        <div class="hud-pill">
          <span data-hud-shift></span>
          <span class="hud-dot" aria-hidden="true">•</span>
          <span class="hud-hearts" data-hud-hearts>♥♥♥</span>
        </div>
        <div class="hud-actions">
          <button type="button" class="icon-btn" data-btn-sound>${ICON_SOUND_ON}</button>
          <button type="button" class="icon-btn" data-btn-haptics>${ICON_HAPTICS}</button>
          <button type="button" class="icon-btn" data-btn-pause>${ICON_PAUSE}</button>
        </div>
      </header>

      <div class="hud-sub-row" data-hud-sub>
        <span class="fever-pill" data-hud-fever>1x</span>
        <span class="tips-pill" data-hud-tips>0</span>
      </div>

      <section class="overlay" data-screen="menu">
        <div class="card card-hero">
          <div class="brand-badge">BOUNCE! • VELVET DOORWAY</div>
          <h1 class="title-logo" data-i18n="appTitle"></h1>
          <p class="subtitle" data-i18n="subtitle"></p>
          <div class="stats-bar" data-menu-stats></div>
          <div class="btn-stack">
            <button type="button" class="btn-primary with-icon" data-action="play-career">
              ${ICON_PLAY}<span data-i18n="menu.continueCareer"></span>
            </button>
            <button type="button" class="btn-secondary with-icon" data-action="open-clubs">
              ${ICON_GRID}<span data-i18n="menu.selectShift"></span>
            </button>
            <button type="button" class="btn-primary gold with-icon" data-action="play-daily"></button>
            <button type="button" class="btn-secondary with-icon" data-action="play-overtime"></button>
            <div class="btn-row">
              <button type="button" class="btn-secondary with-icon" data-action="open-locker">
                ${ICON_TROPHY}<span data-i18n="menu.lockerAndTrophies"></span>
              </button>
              <button type="button" class="btn-secondary with-icon" data-action="open-settings">
                ${ICON_SETTINGS}<span data-i18n="menu.settings"></span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="overlay hidden" data-screen="clubs">
        <div class="card">
          <h2 class="result-title" data-i18n="clubs.title"></h2>
          <div class="club-tabs-grid" data-club-tabs></div>
          <div class="vault-grid" data-shift-grid></div>
          <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
        </div>
      </section>

      <section class="overlay hidden" data-screen="locker">
        <div class="card">
          <h2 class="result-title" data-i18n="locker.title"></h2>
          <div class="stats-bar" data-locker-rank></div>
          <div class="btn-row tab-switch-row">
            <button type="button" class="btn-secondary" data-locker-tab="cosmetics" data-i18n="locker.cosmeticsTab"></button>
            <button type="button" class="btn-secondary" data-locker-tab="trophies" data-i18n="locker.trophiesTab"></button>
          </div>
          <div class="list-scroll" data-locker-list></div>
          <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
        </div>
      </section>

      <section class="overlay hidden" data-screen="settings"></section>

      <section class="overlay hidden" data-screen="pause">
        <div class="card">
          <div class="pause-emblem">${ICON_PAUSE}</div>
          <h2 class="result-title" data-i18n="pause.title"></h2>
          <p class="subtitle" data-i18n="pause.sub"></p>
          <div class="btn-stack">
            <button type="button" class="btn-primary with-icon" data-action="resume">
              ${ICON_PLAY}<span data-i18n="pause.resume"></span>
            </button>
            <button type="button" class="btn-secondary with-icon" data-action="retry">
              ${ICON_RETRY}<span data-i18n="pause.retry"></span>
            </button>
            <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
          </div>
        </div>
      </section>

      <section class="overlay hidden" data-screen="result">
        <div class="card">
          <h2 class="result-title" data-result-title></h2>
          <div class="stars-row" data-result-stars>★★★</div>
          <div class="perfect-badge hidden" data-perfect-badge>${ICON_STAR}<span data-i18n="result.perfectBadge"></span></div>
          <p class="subtitle headline-quote" data-result-headline></p>
          <div class="score-lines" data-result-lines></div>
          <div class="btn-stack">
            <button type="button" class="btn-primary" data-action="next"></button>
            <button type="button" class="btn-primary danger with-icon" data-action="retry">
              ${ICON_RETRY}<span data-i18n="result.retryShift"></span>
            </button>
            <button type="button" class="btn-secondary hidden" data-action="activate-assist" data-i18n="result.assistBtn"></button>
            <div class="btn-row">
              <button type="button" class="btn-secondary with-icon" data-action="share-tabloid">
                ${ICON_SHARE}<span data-i18n="result.shareTabloid"></span>
              </button>
              <button type="button" class="btn-secondary with-icon" data-action="copy-challenge">
                ${ICON_LINK}<span data-i18n="result.copyChallenge"></span>
              </button>
            </div>
            <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
          </div>
        </div>
      </section>

      <section class="overlay hidden" data-screen="wave-choice">
        <div class="card">
          <h2 class="result-title win" data-i18n="overtime.title"></h2>
          <p class="subtitle" data-overtime-summary></p>
          <div class="btn-stack">
            <button type="button" class="btn-primary gold" data-action="overtime-clockout" data-i18n="overtime.clockOut"></button>
            <button type="button" class="btn-primary" data-action="overtime-next"></button>
          </div>
        </div>
      </section>

      <div class="system-banner hidden" data-system-banner></div>
      <div class="toast hidden" data-toast></div>
    </div>
  `;
}
