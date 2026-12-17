// The bot's creep roles (bot src/role.*.js): an icon and a name for each, in
// the order a room's creeps are listed. A role not listed here shows as a
// person with its own name.

import {
  faPersonDigging, faTruck, faAnglesUp, faHelmetSafety, faGem, faWrench, faTrowelBricks, faBoxOpen, faChessQueen,
  faFillDrip, faSeedling, faShieldHalved, faHandFist, faCrosshairs, faKitMedical, faFlag, faBookmark, faEye,
  faTruckFast, faRoute, faHammer, faSackDollar, faUser,
} from '@fortawesome/free-solid-svg-icons';

export const ROLES = {
  miner: { icon: faPersonDigging, label: 'miner', plural: 'miners', about: 'harvests a source' },
  lorry: { icon: faTruck, label: 'lorry', plural: 'lorries', about: 'carries energy around the room' },
  upgrader: { icon: faAnglesUp, label: 'upgrader', plural: 'upgraders', about: 'upgrades the controller' },
  builder: { icon: faHelmetSafety, label: 'builder', plural: 'builders', about: 'builds construction sites' },
  extractor: { icon: faGem, label: 'extractor', plural: 'extractors', about: 'mines the mineral' },
  queen: { icon: faChessQueen, label: 'queen', plural: 'queens', about: 'runs the core (modular plan)' },
  filler: { icon: faFillDrip, label: 'filler', plural: 'fillers', about: 'fills spawns and extensions (modular plan)' },
  courier: { icon: faBoxOpen, label: 'courier', plural: 'couriers', about: 'brings energy to a young colony' },
  repairer: { icon: faWrench, label: 'repairer', plural: 'repairers', about: 'repairs structures' },
  wallRepairer: { icon: faTrowelBricks, label: 'wall repairer', plural: 'wall repairers', about: 'builds up walls and ramparts' },
  harvester: { icon: faSeedling, label: 'harvester', plural: 'harvesters', about: 'harvests and delivers (early rooms)' },
  defender: { icon: faShieldHalved, label: 'defender', plural: 'defenders', about: 'defends the room' },
  attacker: { icon: faHandFist, label: 'attacker', plural: 'attackers', about: 'melee attack' },
  ranger: { icon: faCrosshairs, label: 'ranger', plural: 'rangers', about: 'ranged attack' },
  healer: { icon: faKitMedical, label: 'healer', plural: 'healers', about: 'heals' },
  claimer: { icon: faFlag, label: 'claimer', plural: 'claimers', about: 'claims a new room' },
  reserver: { icon: faBookmark, label: 'reserver', plural: 'reservers', about: 'reserves a remote room' },
  scout: { icon: faEye, label: 'scout', plural: 'scouts', about: 'scouts rooms' },
  remoteHauler: { icon: faTruckFast, label: 'remote hauler', plural: 'remote haulers', about: 'carries remote energy home' },
  longDistanceHarvester: { icon: faRoute, label: 'long-distance harvester', plural: 'long-distance harvesters', about: 'harvests a remote source' },
  dismantler: { icon: faHammer, label: 'dismantler', plural: 'dismantlers', about: 'takes structures down' },
  looter: { icon: faSackDollar, label: 'looter', plural: 'looters', about: 'collects loot' },
};
const ORDER = Object.keys(ROLES);

export function roleInfo(key) {
  return ROLES[key] || { icon: faUser, label: key, plural: key, about: 'other role' };
}

// What an owned room needs to run: without one of these it stalls.
const ESSENTIAL = ['miner', 'lorry', 'upgrader'];

/**
 * A room's creeps by role, in a fixed order, as { key, n, icon, label, missing }.
 * An owned room missing an essential role gets it listed at 0.
 */
export function roleChips(room) {
  const by = room.creepsByRole || {};
  const keys = Object.keys(by).filter((k) => by[k] > 0);
  if (room.owned && room.rcl >= 2) for (const k of ESSENTIAL) if (!keys.includes(k)) keys.push(k);
  return keys
    .sort((a, b) => (ORDER.indexOf(a) === -1 ? 99 : ORDER.indexOf(a)) - (ORDER.indexOf(b) === -1 ? 99 : ORDER.indexOf(b)))
    .map((k) => {
      const info = roleInfo(k);
      const n = by[k] || 0;
      return { key: k, n, icon: info.icon, label: `${n} ${n === 1 ? info.label : info.plural}${n ? '' : ': none'}`, about: info.about, missing: n === 0 };
    });
}
