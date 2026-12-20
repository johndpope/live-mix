// What this program calls itself: the version of the package, and after a plus
// sign which build of it this is. All that is committed between two releases has
// one version, and a newer build can make a sound otherwise and find more in a
// report. So what is made says which build made it, and a later one makes it anew.

import { version as released } from '../../package.json'

/**
 * The first signs of what the build was made of, which scripts/build.mjs puts
 * here. Where the sources run as they are, as in a test, nobody has put it.
 */
declare const LIVE_MIX_BUILD: string

export const version =
  typeof LIVE_MIX_BUILD === 'undefined' ? released : `${released}+${LIVE_MIX_BUILD}`
