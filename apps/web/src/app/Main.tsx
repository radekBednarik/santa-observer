import { useEffect, useMemo } from 'react';
import { MapView } from '../map/MapView.tsx';
import { detectWebGL2 } from '../map/webgl.ts';
import { useSleighBells } from '../audio/useSleighBells.ts';
import { ChaseButton } from '../panels/ChaseButton.tsx';
import { MusicButton } from '../panels/MusicButton.tsx';
import { SoundButton } from '../panels/SoundButton.tsx';
import { SnowButton } from '../festive/SnowButton.tsx';
import { AutoLandmarksButton } from '../landmarks/AutoLandmarksButton.tsx';
import { Snowfall } from '../festive/Snowfall.tsx';
import { FollowButton } from '../panels/FollowButton.tsx';
import { Countdown } from '../panels/Countdown.tsx';
import { InfoPanel } from '../panels/InfoPanel.tsx';
import { MyLocation } from '../panels/MyLocation.tsx';
import { PreviewControls } from '../panels/PreviewControls.tsx';
import { Summary } from '../panels/Summary.tsx';
import { Notices, TIME_NOTICE } from '../panels/Notices.tsx';
import { StopDetails } from '../panels/StopDetails.tsx';
import { StandDetails } from '../panels/StandDetails.tsx';
import { LandmarkCard } from '../panels/LandmarkCard.tsx';
import { ViewToggle } from '../panels/ViewToggle.tsx';
import { BasemapToggle } from '../panels/BasemapToggle.tsx';
import { BringerToggle } from '../bringer/BringerToggle.tsx';
import { StatusView } from '../panels/StatusView.tsx';
import { GuideDialog } from '../guide/Guide.tsx';
import { shouldAutoOpenGuide } from '../guide/guideStorage.ts';
import { createTimeSync } from '../services/timeSync.ts';
import { previewAction } from './previewGuard.ts';
import { createTicker } from './ticker.ts';
import { TickerContext } from './tickerContext.ts';
import { useAppStore } from './store.ts';

// Ready state: trusted clock, frame ticker, and either the map or the text status view.
export function Main() {
  // The loaded route (Santa's) keys the runtime; the chosen gift-bringer's route is swapped into
  // the running ticker, so switching never restarts the time sync (specs/012 R2).
  const baseRoute = useAppStore((s) => s.baseRoute);
  const route = useAppStore((s) => s.route);
  const bringer = useAppStore((s) => s.bringer);
  const config = useAppStore((s) => s.config);
  const webgl2Supported = useAppStore((s) => s.webgl2Supported);

  // Creating these has no side effects; the effect below starts and stops them.
  const runtime = useMemo(() => {
    const initialRoute = baseRoute && useAppStore.getState().route;
    if (!initialRoute) return null;
    const timeSync = createTimeSync();
    const ticker = createTicker({
      route: initialRoute,
      clock: timeSync.clock,
      isTrusted: () => timeSync.clock.isTrusted,
      onTick: () => {
        timeSync.tick();
        const store = useAppStore.getState();
        if (store.mode !== 'preview' || !store.route) return;
        const action = previewAction({
          mode: store.mode,
          previewStatus: store.previewClock?.status ?? null,
          route: store.route,
          liveNowUtc: timeSync.clock.now(),
        });
        if (action === 'live-departure') store.endPreviewForLiveDeparture();
        else if (action === 'exit') store.exitPreview();
      },
      onSnapshot: (state, nowUtc) => {
        useAppStore.getState().setSnapshot(state, nowUtc);
      },
    });
    return { timeSync, ticker };
  }, [baseRoute]);

  useEffect(() => {
    if (runtime && route) runtime.ticker.setRoute(route);
  }, [runtime, route]);

  useEffect(() => {
    window.__SANTA_BRINGER__ = bringer;
  }, [bringer]);

  useEffect(() => {
    useAppStore.getState().setWebgl2Supported(detectWebGL2());
  }, []);

  // A first visit (or a new guide version) opens the how-to-use guide as soon as the map or the
  // text view is decided, never over the loading or error screens (specs/013 FR-001).
  const viewDecided = webgl2Supported !== null;
  useEffect(() => {
    if (viewDecided && shouldAutoOpenGuide()) useAppStore.getState().openGuide('auto');
  }, [viewDecided]);

  // Background music, and faint bells and effects while he is out (specs/027).
  useSleighBells(runtime?.ticker ?? null);

  useEffect(() => {
    if (!runtime) return;
    const { timeSync, ticker } = runtime;
    let disposed = false;
    // Show Santa only once server time is known (FR-006); a total failure falls back to the
    // device clock after the sync attempt completes.
    // Show the "time not verified" notice once per untrusted period, so a dismissed notice does
    // not come back on every resync (focus, visibility, interval).
    let timeNoticeShown = false;
    const unsubscribe = timeSync.onSync(() => {
      const store = useAppStore.getState();
      if (timeSync.clock.isTrusted) {
        store.dismissNotice(TIME_NOTICE.id);
        timeNoticeShown = false;
      } else if (!timeNoticeShown) {
        store.pushNotice(TIME_NOTICE);
        timeNoticeShown = true;
      }
      ticker.refresh();
    });
    timeSync.start();
    void timeSync.firstSync.then(() => {
      if (!disposed) ticker.start();
    });
    return () => {
      disposed = true;
      unsubscribe();
      ticker.stop();
      timeSync.stop();
    };
  }, [runtime]);

  // Live vs preview: everything downstream reads the active clock (FR-024).
  const previewClock = useAppStore((st) => st.previewClock);
  useEffect(() => {
    if (!runtime) return;
    runtime.ticker.setClock(previewClock ?? runtime.timeSync.clock);
  }, [runtime, previewClock]);

  return (
    <TickerContext value={runtime?.ticker ?? null}>
      <main className="app" data-testid="app-ready">
        <Snowfall />
        <Notices />
        <PreviewControls />
        <GuideDialog />
        {webgl2Supported === false && <StatusView />}
        {webgl2Supported === true && config && route && (
          <>
            <MapView config={config} route={route} />
            <Countdown />
            <InfoPanel />
            <Summary />
            <StopDetails />
            <StandDetails />
            <LandmarkCard />
            <ViewToggle />
            <BasemapToggle />
            <BringerToggle />
            <MyLocation />
            {/* Follow Santa with "Behind Santa" beside it on the globe (specs/005), then the
                music, bells, snowfall and landmark-tile switches (specs/027, 008, 011, 022). */}
            <div className="follow-controls">
              <FollowButton />
              <ChaseButton />
              <MusicButton />
              <SoundButton />
              <SnowButton />
              <AutoLandmarksButton />
            </div>
          </>
        )}
      </main>
    </TickerContext>
  );
}
