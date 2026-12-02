import { useCallback, useEffect, useRef, useState } from 'react'

import {
  MAX_ANNOUNCEMENTS,
  NEW_RECORD_HIGHLIGHT_MS,
  POLL_INTERVAL_MS,
} from '@/config/announcements'
import { useAutoOpenMatchingPdfs } from '@/hooks/useAutoOpenMatchingPdfs'
import { fetchBseAnnouncements } from '@/services/bseAnnouncementService'
import type { BseAnnouncement } from '@/types/bseAnnouncement'
import {
  loadAnnouncementsFromStorage,
  saveAnnouncementsToStorage,
} from '@/utils/announcementStorage'
import {
  filterAnnouncementsByScripRange,
  getAnnouncementKey,
  sortAnnouncementsDesc,
  syncAnnouncements,
} from '@/utils/announcementSync'

type UseBseAnnouncementsResult = {
  announcements: BseAnnouncement[]
  isInitialLoading: boolean
  isUpdating: boolean
  hasUpdateError: boolean
  isPaused: boolean
  lastUpdated: Date | null
  newRecordKeys: Set<string>
  initialError: string | null
  fetchLatest: () => void
}

export function useBseAnnouncements(): UseBseAnnouncementsResult {
  const storedAll = loadAnnouncementsFromStorage()
  const storedRaw = filterAnnouncementsByScripRange(storedAll)
  const storedOnInit = sortAnnouncementsDesc(storedRaw).slice(0, MAX_ANNOUNCEMENTS)

  if (storedAll.length !== storedOnInit.length) {
    saveAnnouncementsToStorage(storedOnInit)
  }

  const [announcements, setAnnouncements] = useState<BseAnnouncement[]>(storedOnInit)
  const [isInitialLoading, setIsInitialLoading] = useState(storedOnInit.length === 0)
  const [isUpdating, setIsUpdating] = useState(false)
  const [hasUpdateError, setHasUpdateError] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [newRecordKeys, setNewRecordKeys] = useState<Set<string>>(new Set())
  const [initialError, setInitialError] = useState<string | null>(null)
  /** Bumps when announcement data is committed so we can stamp uiDisplayAt after paint. */
  const [displayStampVersion, setDisplayStampVersion] = useState(0)

  const { handleNewAnnouncements } = useAutoOpenMatchingPdfs()

  const announcementsRef = useRef(announcements)
  const handleNewAnnouncementsRef = useRef(handleNewAnnouncements)
  handleNewAnnouncementsRef.current = handleNewAnnouncements
  const isFetchingRef = useRef(false)
  const isMountedRef = useRef(true)
  const abortControllerRef = useRef<AbortController | null>(null)
  const pollTimeoutRef = useRef<number | null>(null)
  const highlightTimeoutRef = useRef<number | null>(null)
  const hasFetchedOnceRef = useRef(false)
  /** Keys from the latest data update still waiting for a post-paint uiDisplayAt stamp. */
  const pendingUiDisplayKeysRef = useRef<Set<string> | null>(null)

  announcementsRef.current = announcements

  const clearPollTimeout = useCallback(() => {
    if (pollTimeoutRef.current !== null) {
      window.clearTimeout(pollTimeoutRef.current)
      pollTimeoutRef.current = null
    }
  }, [])

  const clearHighlightTimeout = useCallback(() => {
    if (highlightTimeoutRef.current !== null) {
      window.clearTimeout(highlightTimeoutRef.current)
      highlightTimeoutRef.current = null
    }
  }, [])

  const applyHighlight = useCallback(
    (keys: string[]) => {
      if (keys.length === 0) return

      setNewRecordKeys(new Set(keys))
      clearHighlightTimeout()
      highlightTimeoutRef.current = window.setTimeout(() => {
        if (isMountedRef.current) {
          setNewRecordKeys(new Set())
        }
      }, NEW_RECORD_HIGHLIGHT_MS)
    },
    [clearHighlightTimeout],
  )

  const applySyncResult = useCallback(
    (apiRecords: BseAnnouncement[], apiResponseAt: number) => {
      const { records, newKeys, hasChanges } = syncAnnouncements(
        announcementsRef.current,
        apiRecords,
        MAX_ANNOUNCEMENTS,
      )

      // Always run auto-open handler so the first sync can establish a baseline
      // even when there are no local changes yet.
      handleNewAnnouncementsRef.current(records, newKeys)

      if (hasChanges) {
        // Stamp only apiResponseAt here. uiDisplayAt is captured after the table
        // has rendered (useEffect + double requestAnimationFrame below).
        const apiKeySet = new Set(
          filterAnnouncementsByScripRange(apiRecords).map(getAnnouncementKey),
        )
        const stampedRecords = records.map((record) => {
          if (!apiKeySet.has(getAnnouncementKey(record))) return record
          const { uiDisplayAt: _omitUiDisplayAt, ...rest } = record
          return { ...rest, apiResponseAt }
        })

        pendingUiDisplayKeysRef.current = apiKeySet
        announcementsRef.current = stampedRecords
        setAnnouncements(stampedRecords)
        saveAnnouncementsToStorage(stampedRecords)
        setDisplayStampVersion((version) => version + 1)
        applyHighlight(newKeys)
      }

      return hasChanges
    },
    [applyHighlight],
  )

  // After updated announcement rows are committed and painted, capture uiDisplayAt.
  // useEffect runs after React commit/paint; double rAF aligns closer to the frame
  // where the updated table content is actually on screen.
  useEffect(() => {
    if (displayStampVersion === 0) return

    const pendingKeys = pendingUiDisplayKeysRef.current
    if (!pendingKeys || pendingKeys.size === 0) return

    let cancelled = false
    let outerRafId = 0
    let innerRafId = 0

    outerRafId = window.requestAnimationFrame(() => {
      innerRafId = window.requestAnimationFrame(() => {
        if (cancelled || !isMountedRef.current) return
        if (pendingUiDisplayKeysRef.current !== pendingKeys) return

        const uiDisplayAt = Date.now()
        pendingUiDisplayKeysRef.current = null

        setAnnouncements((previous) => {
          const next = previous.map((record) =>
            pendingKeys.has(getAnnouncementKey(record))
              ? { ...record, uiDisplayAt }
              : record,
          )
          announcementsRef.current = next
          saveAnnouncementsToStorage(next)
          return next
        })
      })
    })

    return () => {
      cancelled = true
      window.cancelAnimationFrame(outerRafId)
      window.cancelAnimationFrame(innerRafId)
    }
  }, [displayStampVersion])

  const scheduleNextPoll = useCallback(
    (delay: number = POLL_INTERVAL_MS) => {
      // Keep polling even when the listing tab is hidden (e.g. user is viewing a PDF),
      // so new matching PDFs can still auto-open in background tabs.
      if (!isMountedRef.current) return

      clearPollTimeout()
      pollTimeoutRef.current = window.setTimeout(() => {
        void pollRef.current()
      }, delay)
    },
    [clearPollTimeout],
  )

  const performFetch = useCallback(async (options: { manual?: boolean } = {}): Promise<boolean> => {
    if (!isMountedRef.current) return false

    // Manual click may interrupt a silent background poll so the spinner can show.
    if (isFetchingRef.current && options.manual !== true) return false

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller
    isFetchingRef.current = true

    const showUpdating =
      options.manual === true || announcementsRef.current.length === 0

    if (showUpdating) {
      setIsUpdating(true)
    }
    setHasUpdateError(false)

    try {
      // Cold start / empty list: one backend request with minute fallbacks.
      // Steady polling: current minute only (backend short cache ≈ instant).
      const { records: apiRecords, apiResponseAt } = await fetchBseAnnouncements({
        signal: controller.signal,
        allowMinuteFallback: !hasFetchedOnceRef.current,
      })

      if (!isMountedRef.current || abortControllerRef.current !== controller) return false

      applySyncResult(apiRecords, apiResponseAt)
      setLastUpdated(new Date())
      setInitialError(null)
      hasFetchedOnceRef.current = true
      return true
    } catch (fetchError) {
      if (fetchError instanceof DOMException && fetchError.name === 'AbortError') {
        return false
      }

      if (!isMountedRef.current || abortControllerRef.current !== controller) return false

      setHasUpdateError(true)

      if (!hasFetchedOnceRef.current && announcementsRef.current.length === 0) {
        setInitialError('Unable to fetch the latest BSE announcements. Please try again.')
      }

      return false
    } finally {
      // Only the latest in-flight request clears loading flags (avoids race on abort).
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
        if (isMountedRef.current) {
          isFetchingRef.current = false
          if (showUpdating) {
            setIsUpdating(false)
          }
          setIsInitialLoading(false)
        }
      }
    }
  }, [applySyncResult])

  const pollRef = useRef<() => Promise<void>>(async () => {})

  pollRef.current = async () => {
    if (!isMountedRef.current) return

    setIsPaused(false)

    if (isFetchingRef.current) {
      scheduleNextPoll()
      return
    }

    await performFetch()

    if (isMountedRef.current) {
      scheduleNextPoll()
    }
  }

  const fetchLatest = useCallback(() => {
    clearPollTimeout()
    // Always show spinner on click — even if a silent 0.5s poll is in progress.
    setIsUpdating(true)
    void performFetch({ manual: true }).finally(() => {
      if (isMountedRef.current) {
        scheduleNextPoll()
      }
    })
  }, [clearPollTimeout, performFetch, scheduleNextPoll])

  useEffect(() => {
    isMountedRef.current = true

    void performFetch().finally(() => {
      if (isMountedRef.current) {
        scheduleNextPoll()
      }
    })

    // On return to the listing tab, refresh immediately (sync already continues while hidden).
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !isMountedRef.current) return
      if (isFetchingRef.current) return

      clearPollTimeout()
      void performFetch().finally(() => {
        if (isMountedRef.current) {
          scheduleNextPoll()
        }
      })
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      isMountedRef.current = false
      clearPollTimeout()
      clearHighlightTimeout()
      abortControllerRef.current?.abort()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [clearHighlightTimeout, clearPollTimeout, performFetch, scheduleNextPoll])

  return {
    announcements,
    isInitialLoading,
    isUpdating,
    hasUpdateError,
    isPaused,
    lastUpdated,
    newRecordKeys,
    initialError,
    fetchLatest,
  }
}
