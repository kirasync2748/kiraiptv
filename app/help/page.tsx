import { pageMetadata } from "@/lib/site-metadata";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Keyboard,
  List,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RefreshCw,
  Settings2,
  Shield,
  ShieldCheck,
  Volume2,
  WifiOff,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import styles from "@/app/styles/pages/HelpPage.module.scss";

export function generateMetadata() {
  return pageMetadata(
    "/help",
    "Help & Player Guide",
    "Learn how to use KiraIPTV: player controls, keyboard shortcuts, stream sources, proxy failover, channel reordering, and troubleshooting tips."
  );
}

const contents = [
  { id: "quick-start", label: "Quick start" },
  { id: "player-controls", label: "Player controls" },
  { id: "shortcuts", label: "Keyboard shortcuts" },
  { id: "sources", label: "Sources & proxy" },
  { id: "find-channels", label: "Find & reorder channels" },
  { id: "verify", label: "Check stream health" },
  { id: "troubleshooting", label: "Troubleshooting" },
  { id: "privacy", label: "Privacy" },
];

const controls = [
  {
    icon: Play,
    name: "Play / Pause",
    detail: "Starts or pauses the live stream. Some browsers need one tap before sound plays.",
    keys: ["Space", "K"],
  },
  {
    icon: ChevronLeft,
    name: "Previous / Next channel",
    detail:
      "Switches to the previous or next channel in your saved order. Focus the player to use the arrow keys.",
    keys: ["←", "→"],
  },
  {
    icon: Volume2,
    name: "Volume",
    detail:
      "Tap the speaker to mute or unmute. When the slider is hidden, tapping also opens it. You can focus the player and use the up and down arrows; some phones require their volume buttons.",
    keys: ["M", "↑", "↓"],
  },
  {
    icon: List,
    name: "Source",
    detail: "Switches between the mirrors available for the current channel.",
    keys: [],
  },
  {
    icon: Shield,
    name: "Proxy Auto / On / Off",
    detail:
      "Cycles between Auto, Proxy On and Proxy Off. Auto chooses a route based on the source and may retry through the relay.",
    keys: [],
  },
  {
    icon: Settings2,
    name: "Quality",
    detail:
      "Appears when the player receives quality levels from a stream. Auto lets the player select a level.",
    keys: [],
  },
  {
    icon: RectangleHorizontal,
    name: "Theater mode",
    detail: "Gives the player a taller frame without leaving the page.",
    keys: ["T"],
  },
  {
    icon: Maximize,
    name: "Fullscreen",
    detail:
      "Opens fullscreen when the browser allows it, with a page-filling fallback otherwise. On touch devices, the player tries to use landscape. Fit shows the whole picture; Fill crops the edges. Use the fullscreen button or Esc to leave.",
    keys: ["F"],
  },
  {
    icon: Volume2,
    name: "Fullscreen touch gestures",
    detail:
      "In fullscreen, swipe up or down on the left half to adjust the video image brightness, or on the right half to adjust volume. Brightness does not change the device setting. Some browsers require the device volume buttons.",
    keys: [],
  },
  {
    icon: PictureInPicture2,
    name: "Picture in Picture",
    detail:
      "Opens the stream in a floating window when picture-in-picture is supported by the browser and device.",
    keys: [],
  },
  {
    icon: Copy,
    name: "Copy M3U8",
    detail:
      "Copies the active source address for use in a compatible player. The source may still be restricted or unavailable.",
    keys: [],
  },
];

const shortcuts = [
  { keys: ["Space", "K"], label: "Play or pause" },
  { keys: ["M"], label: "Mute or unmute" },
  { keys: ["F"], label: "Fullscreen" },
  { keys: ["T"], label: "Theater mode" },
  { keys: ["↑", "↓"], label: "Volume (focus the player)" },
  { keys: ["←", "→"], label: "Previous / next channel (focus the player)" },
];

export default function HelpPage() {
  return (
    <div className={styles.page}>
      <Header />

      <main id="main" className={`app-container ${styles.main}`}>
        <section className={styles.hero} aria-labelledby="help-heading">
          <span className={styles.eyebrow}>
            <BookOpen size={14} aria-hidden="true" />
            Help Center
          </span>
          <h1 id="help-heading" className={styles.heroTitle}>
            Run the player like a pro
          </h1>
          <p className={styles.heroLead}>
            Everything you need to watch, reorder, and rescue a live stream — from the first tap to
            the last troubleshooting step.
          </p>

          <div className={styles.heroChips}>
            <span className={styles.chip}>
              <CheckCircle2 size={13} aria-hidden="true" />
              No account needed
            </span>
            <span className={styles.chip}>
              <RefreshCw size={13} aria-hidden="true" />
              Automatic failover
            </span>
            <span className={styles.chip}>
              <Keyboard size={13} aria-hidden="true" />
              Keyboard ready
            </span>
          </div>

          <div className={styles.heroActions}>
            <Link href="/" className={styles.primaryBtn}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Live TV</span>
            </Link>
            <a href="#quick-start" className={styles.ghostBtn}>
              <span>Start with the basics</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>
        </section>

        <div className={styles.layout}>
          <aside className={styles.toc} aria-label="On this page">
            <p className={styles.tocLabel}>On this page</p>
            <nav className={styles.tocNav}>
              {contents.map((item) => (
                <a key={item.id} href={`#${item.id}`} className={styles.tocLink}>
                  {item.label}
                </a>
              ))}
            </nav>
          </aside>

          <div className={styles.content}>
            <section
              id="quick-start"
              className={styles.section}
              aria-labelledby="quick-start-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  01
                </span>
                <div>
                  <h2 id="quick-start-title">Start watching in three steps</h2>
                  <p>
                    Choose a channel, start playback, and let the player try other sources if
                    needed.
                  </p>
                </div>
              </header>

              <ol className={styles.steps}>
                <li className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    1
                  </span>
                  <div>
                    <h3>Choose a channel</h3>
                    <p>
                      On the Live TV page, scroll to <strong>All Channels</strong> and select a
                      tile. The player starts connecting to that channel without moving the page.
                    </p>
                  </div>
                </li>
                <li className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    2
                  </span>
                  <div>
                    <h3>Press play if your browser asks</h3>
                    <p>
                      Browsers sometimes block sound until you interact. Press the play button in
                      the control bar, or press <kbd>Space</kbd>.
                    </p>
                  </div>
                </li>
                <li className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    3
                  </span>
                  <div>
                    <h3>Let the player recover for you</h3>
                    <p>
                      If a source fails, the player may retry through the relay, try another source,
                      and eventually move to the next channel. You can also pick a source yourself.
                    </p>
                  </div>
                </li>
              </ol>
            </section>

            <section
              id="player-controls"
              className={styles.section}
              aria-labelledby="player-controls-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  02
                </span>
                <div>
                  <h2 id="player-controls-title">Player controls</h2>
                  <p>
                    During playback, controls fade after five seconds of inactivity when no menu is
                    open. Move the pointer, focus a control, or tap the video to show them again.
                    Controls remain visible when playback is paused.
                  </p>
                </div>
              </header>

              <dl className={styles.controlList}>
                {controls.map((control) => {
                  const Icon = control.icon;
                  return (
                    <div key={control.name} className={styles.controlRow}>
                      <dt className={styles.controlName}>
                        <span className={styles.controlIcon} aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        {control.name}
                      </dt>
                      <dd className={styles.controlDetail}>{control.detail}</dd>
                      <dd className={styles.controlKeys}>
                        {control.keys.length > 0 ? (
                          control.keys.map((key) => <kbd key={key}>{key}</kbd>)
                        ) : (
                          <span className={styles.controlKeysEmpty} aria-label="No shortcut">
                            —
                          </span>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <p className={styles.note}>
                <Pause size={15} aria-hidden="true" />
                <span>
                  The broadcast continues while paused. When you resume, playback may be behind the
                  live edge or jump forward, depending on the stream and browser.
                </span>
              </p>
            </section>

            <section id="shortcuts" className={styles.section} aria-labelledby="shortcuts-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  03
                </span>
                <div>
                  <h2 id="shortcuts-title">Keyboard shortcuts</h2>
                  <p>
                    These shortcuts work on the Live TV page. Focus the player or one of its buttons
                    to use the arrow keys; on channel cards, arrow keys reorder your lineup.
                    Shortcuts do not take over text fields, sliders, links, menus, or other dialogs.
                    Space activates a focused button instead of toggling the video.
                  </p>
                </div>
              </header>

              <div className={styles.shortcutGrid}>
                {shortcuts.map((shortcut) => (
                  <div key={shortcut.label} className={styles.shortcutCard}>
                    <span className={styles.shortcutKeys}>
                      {shortcut.keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                    <span className={styles.shortcutLabel}>{shortcut.label}</span>
                  </div>
                ))}
              </div>
            </section>

            <section id="sources" className={styles.section} aria-labelledby="sources-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  04
                </span>
                <div>
                  <h2 id="sources-title">Sources, relay, and failover</h2>
                  <p>Every channel ships with one or more mirrors. Here is how the player picks.</p>
                </div>
              </header>

              <div className={styles.twoCol}>
                <div className={styles.infoCard}>
                  <h3>
                    <List size={15} aria-hidden="true" />
                    Source menu
                  </h3>
                  <p>
                    The <strong>Source</strong> button lists the current channel’s sources. A source
                    marked <em>failed</em> did not play during the current attempt; that result can
                    change with the source, device, or network.
                  </p>
                </div>

                <div className={styles.infoCard}>
                  <h3>
                    <Shield size={15} aria-hidden="true" />
                    KiraProxy relay
                  </h3>
                  <p>
                    The relay fetches stream data for the player. <strong>Auto</strong> may start
                    with the relay for HTTP links or sources marked as needing it, and can retry
                    through it after a direct failure. <strong>On</strong> forces the relay;{" "}
                    <strong>Off</strong> stays direct.
                  </p>
                </div>
              </div>

              <h3 className={styles.subHeading}>What happens when a stream fails</h3>
              <ol className={styles.flowList}>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    1
                  </span>
                  <div>
                    <strong>Initial connection</strong>
                    <p>Auto selects a direct connection or the relay based on the source.</p>
                  </div>
                </li>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    2
                  </span>
                  <div>
                    <strong>Relay retry</strong>
                    <p>Auto may retry a failed direct source through KiraProxy.</p>
                  </div>
                </li>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    3
                  </span>
                  <div>
                    <strong>Next mirror</strong>
                    <p>The player tries the next source automatically.</p>
                  </div>
                </li>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    4
                  </span>
                  <div>
                    <strong>Next channel</strong>
                    <p>
                      When every mirror fails, a five-second countdown moves to the next channel.
                    </p>
                  </div>
                </li>
              </ol>
            </section>

            <section
              id="find-channels"
              className={styles.section}
              aria-labelledby="find-channels-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  05
                </span>
                <div>
                  <h2 id="find-channels-title">Find and reorder channels</h2>
                  <p>The directory is yours: arrange it the way you watch.</p>
                </div>
              </header>

              <div className={styles.tipList}>
                <div className={styles.tip}>
                  <span className={styles.tipIcon} aria-hidden="true">
                    <GripVertical size={15} />
                  </span>
                  <div>
                    <h3>Drag to reorder</h3>
                    <p>
                      On a computer, drag any tile onto another to move it. On touch screens, press
                      and hold a tile for a moment, then drag. The order is saved in this browser.
                    </p>
                  </div>
                </div>

                <div className={styles.tip}>
                  <span className={styles.tipIcon} aria-hidden="true">
                    <Keyboard size={15} />
                  </span>
                  <div>
                    <h3>Reorder with the keyboard</h3>
                    <p>
                      Focus a channel tile with Tab, then use the arrow keys to move it earlier or
                      later in your order.
                    </p>
                  </div>
                </div>

                <div className={styles.tip}>
                  <span className={styles.tipIcon} aria-hidden="true">
                    <RefreshCw size={15} />
                  </span>
                  <div>
                    <h3>Reset order</h3>
                    <p>
                      A <strong>Reset order</strong> button appears beside the heading once you have
                      a custom order. It restores the default list after a confirmation.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section id="verify" className={styles.section} aria-labelledby="verify-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  06
                </span>
                <div>
                  <h2 id="verify-title">Check stream health</h2>
                  <p>
                    On the Live TV page, select Verify channels in the footer to check the catalogue
                    from the server.
                  </p>
                </div>
              </header>

              <div className={styles.verifyGrid}>
                <div className={styles.verifyCard}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <strong>Live</strong>
                  <p>The server received a manifest and its first listed resource.</p>
                </div>
                <div className={styles.verifyCard}>
                  <Shield size={16} aria-hidden="true" />
                  <strong>Proxy</strong>
                  <p>A source answered and its settings suggest using the relay.</p>
                </div>
                <div className={styles.verifyCard}>
                  <WifiOff size={16} aria-hidden="true" />
                  <strong>Offline</strong>
                  <p>No source passed the server check.</p>
                </div>
              </div>

              <p className={styles.paragraph}>
                The check starts when you open it without existing results. Select{" "}
                <strong>Re-verify All</strong> to run it again. Filter the results and use{" "}
                <strong>Watch</strong> or <strong>Proxy</strong> to try a channel. The server checks
                several channels in parallel and stops at the first source that passes its check;
                playback starts from the channel’s first source and can try alternatives. A server
                result does not guarantee playback on your device, and completion time can vary.
              </p>
            </section>

            <section
              id="troubleshooting"
              className={styles.section}
              aria-labelledby="troubleshooting-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  07
                </span>
                <div>
                  <h2 id="troubleshooting-title">Troubleshooting</h2>
                  <p>Most playback problems clear up with one of these steps.</p>
                </div>
              </header>

              <div className={styles.faq}>
                <details>
                  <summary>Nothing plays until I press play</summary>
                  <p>
                    Browsers block sound and autoplay until you interact with the page. Press the
                    play button in the control bar or <kbd>Space</kbd>. If the video still does not
                    start, press the <strong>Source</strong> button and pick another mirror.
                  </p>
                </details>

                <details>
                  <summary>The player stays on “Connecting…”</summary>
                  <p>
                    The player may retry a slow or failed source through the relay or move to
                    another source. You can open <strong>Source</strong> and choose another, or
                    cycle the <strong>Proxy</strong> button to <strong>Proxy On</strong> to force
                    the relay.
                  </p>
                </details>

                <details>
                  <summary>Why does the player say “Proxy”?</summary>
                  <p>
                    The player selected the relay because of its settings, the source address, or a
                    failed direct attempt. The relay fetches the stream and needs no account.
                  </p>
                </details>

                <details>
                  <summary>A channel is marked offline</summary>
                  <p>
                    The saved status or latest server check did not find a working source. Run{" "}
                    <strong>Verify</strong> for a fresh check, try the channel, or keep browsing. A
                    server check can differ from playback on your network.
                  </p>
                </details>

                <details>
                  <summary>I cannot hear the channel or change its volume</summary>
                  <p>
                    If muted, tap the speaker to unmute. If the slider is hidden, that tap also
                    reveals it. Check the device volume and any connected headphones. Some mobile
                    browsers require the device’s physical volume buttons.
                  </p>
                </details>

                <details>
                  <summary>Fullscreen or picture-in-picture is not working</summary>
                  <p>
                    Browser and device support varies. Fullscreen may use a page-filling fallback
                    with browser bars still visible, and picture-in-picture may be unavailable. Try
                    another supported browser or use the regular player.
                  </p>
                </details>

                <details>
                  <summary>My custom channel order disappeared</summary>
                  <p>
                    The order lives in this browser&apos;s local storage. Clearing site data, using
                    private browsing, or switching browsers starts from the default list.
                  </p>
                </details>

                <details>
                  <summary>The controls vanished</summary>
                  <p>
                    The control bar hides itself after five seconds of playback. Move the pointer
                    over the video or tap it once to bring the controls back.
                  </p>
                </details>

                <details>
                  <summary>Can I keep KiraIPTV on my home screen?</summary>
                  <p>
                    If your browser offers it, use <strong>Add to Home Screen</strong> or{" "}
                    <strong>Install app</strong>. In Safari on iPhone or iPad, look in the Share
                    menu. Previously visited pages may be available offline; live streams need a
                    connection.
                  </p>
                </details>
              </div>
            </section>

            <section id="privacy" className={styles.section} aria-labelledby="privacy-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  08
                </span>
                <div>
                  <h2 id="privacy-title">Privacy and accounts</h2>
                  <p>KiraIPTV is built to work without a login.</p>
                </div>
              </header>

              <p className={styles.paragraph}>
                No account is needed. A random tab identifier in session storage helps estimate
                active viewers, and your channel order is stored in this browser. When you play a
                stream directly, its provider can see connection information such as your IP
                address. A relay contacts the provider on your behalf; deployments may also use
                analytics.
              </p>
              <p className={styles.paragraph}>
                Channels, logos, and stream links belong to their respective public sources. Read
                the <Link href="/about">full disclaimer</Link> for details.
              </p>
            </section>

            <section className={styles.cta} aria-labelledby="help-cta-title">
              <div>
                <h2 id="help-cta-title">Ready when you are</h2>
                <p>Pick a channel and the player handles the rest.</p>
              </div>
              <Link href="/" className={styles.primaryBtn}>
                <Play size={15} aria-hidden="true" />
                <span>Watch Live TV</span>
              </Link>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
