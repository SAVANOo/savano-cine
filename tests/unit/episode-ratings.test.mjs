import assert from 'node:assert/strict'
import test from 'node:test'
import { mapSeasonEpisodeRatings } from '../../scripts/episode-ratings.mjs'

test('mapSeasonEpisodeRatings maps votes and skips empty episodes', () => {
  const result = mapSeasonEpisodeRatings(3, {
    episodes: [
      { episode_number: 1, vote_average: 7.35 },
      { episode_number: 2, vote_average: 0 },
      { episode_number: 3, vote_average: 8.9 },
      { episode_number: null, vote_average: 5 },
      { episode_number: 4, vote_average: null },
    ],
  })
  assert.deepEqual(result, { '3:1': 7.4, '3:3': 8.9 })
})

test('mapSeasonEpisodeRatings tolerates malformed payloads', () => {
  assert.deepEqual(mapSeasonEpisodeRatings(1, null), {})
  assert.deepEqual(mapSeasonEpisodeRatings(1, { episodes: 'nope' }), {})
  assert.deepEqual(mapSeasonEpisodeRatings(1, {}), {})
})
