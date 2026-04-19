import { useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Subscribe to Supabase realtime changes on a table.
 * Debounces the callback to prevent infinite refresh loops when
 * a callback itself triggers further DB writes (e.g. notifications).
 */
export function useRealtime(channelName, table, filter, callback, debounceMs = 1500) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  // Track whether we're currently handling a realtime event
  const handlingRef = useRef(false)
  const timerRef = useRef(null)

  useEffect(() => {
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table,
        ...(filter || {}),
      }, () => {
        // Debounce: if a callback is already scheduled, skip
        if (handlingRef.current) return

        // Clear any pending timer
        if (timerRef.current) clearTimeout(timerRef.current)

        handlingRef.current = true
        timerRef.current = setTimeout(() => {
          callbackRef.current()
          // Allow next event after a cooldown
          setTimeout(() => { handlingRef.current = false }, debounceMs)
        }, 300) // Small delay to batch rapid events
      })
      .subscribe()

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      supabase.removeChannel(channel)
    }
  }, [channelName, table, debounceMs])
}
