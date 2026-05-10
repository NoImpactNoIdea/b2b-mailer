import { env } from '../../../config/env';

export interface Coordinates {
  zip: string;
  lat: number;
  lon: number;
  label: string;
}

export interface HourlyForecastPeriod {
  startTime: string;
  endTime: string;
  temperature: number;
  temperatureUnit: string;
  shortForecast?: string;
}

export interface FreezeWindow {
  startTime: Date;
  endTime: Date;
  minTempF: number;
  durationHours: number;
}

export interface NwsAlert {
  id: string;
  event: string;
  headline: string;
  description: string;
  areaDesc: string;
  sent?: string;
  effective?: string;
  onset?: string;
  expires?: string;
  parameters: Record<string, string[]>;
}

export interface HailAlertMatch {
  alert: NwsAlert;
  hailSizeIn: number;
}

interface ZipLookupResponse {
  places?: Array<{
    latitude?: string;
    longitude?: string;
    'place name'?: string;
    state?: string;
  }>;
}

interface NwsPointsResponse {
  properties?: {
    forecastHourly?: string;
  };
}

interface NwsHourlyForecastResponse {
  properties?: {
    periods?: HourlyForecastPeriod[];
  };
}

interface NwsAlertsResponse {
  features?: Array<{
    id?: string;
    properties?: Partial<NwsAlert>;
  }>;
}

const zipCache = new Map<string, Coordinates>();
const hourlyUrlCache = new Map<string, string>();
const forecastCache = new Map<string, HourlyForecastPeriod[]>();
const alertsCache = new Map<string, NwsAlert[]>();

const trimBaseUrl = (url: string): string => url.replace(/\/+$/, '');

const fetchJson = async <T>(url: string): Promise<T> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/geo+json, application/json',
        'User-Agent': env.NWS_USER_AGENT,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`GET ${url} returned ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
};

export const getCoordinatesForZip = async (zip: string): Promise<Coordinates | null> => {
  const normalized = zip.trim();
  const cached = zipCache.get(normalized);
  if (cached) return cached;

  const url = `${trimBaseUrl(env.ZIP_GEOCODE_BASE_URL)}/us/${encodeURIComponent(normalized)}`;
  const payload = await fetchJson<ZipLookupResponse>(url);
  const place = payload.places?.[0];
  const lat = Number(place?.latitude);
  const lon = Number(place?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const labelParts = [place?.['place name'], place?.state].filter(Boolean);
  const point = {
    zip: normalized,
    lat,
    lon,
    label: labelParts.length ? labelParts.join(', ') : normalized,
  };
  zipCache.set(normalized, point);
  return point;
};

const getHourlyForecastUrl = async (point: Coordinates): Promise<string | null> => {
  const cached = hourlyUrlCache.get(point.zip);
  if (cached) return cached;

  const coords = `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
  const url = `${trimBaseUrl(env.NWS_API_BASE_URL)}/points/${coords}`;
  const payload = await fetchJson<NwsPointsResponse>(url);
  const forecastHourly = payload.properties?.forecastHourly;
  if (!forecastHourly) return null;

  hourlyUrlCache.set(point.zip, forecastHourly);
  return forecastHourly;
};

export const getHourlyForecastForZip = async (zip: string): Promise<HourlyForecastPeriod[]> => {
  const cached = forecastCache.get(zip);
  if (cached) return cached;

  const point = await getCoordinatesForZip(zip);
  if (!point) return [];
  const forecastUrl = await getHourlyForecastUrl(point);
  if (!forecastUrl) return [];

  const payload = await fetchJson<NwsHourlyForecastResponse>(forecastUrl);
  const periods = payload.properties?.periods ?? [];
  forecastCache.set(zip, periods);
  return periods;
};

export const getActiveAlertsForZip = async (zip: string): Promise<NwsAlert[]> => {
  const cached = alertsCache.get(zip);
  if (cached) return cached;

  const point = await getCoordinatesForZip(zip);
  if (!point) return [];

  const coords = `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
  const url = `${trimBaseUrl(env.NWS_API_BASE_URL)}/alerts/active?point=${coords}`;
  const payload = await fetchJson<NwsAlertsResponse>(url);
  const alerts = (payload.features ?? []).flatMap((feature) => {
    const props = feature.properties;
    if (!props) return [];
    return [
      {
        id: String(props.id ?? feature.id ?? ''),
        event: String(props.event ?? ''),
        headline: String(props.headline ?? ''),
        description: String(props.description ?? ''),
        areaDesc: String(props.areaDesc ?? ''),
        ...(props.sent ? { sent: props.sent } : {}),
        ...(props.effective ? { effective: props.effective } : {}),
        ...(props.onset ? { onset: props.onset } : {}),
        ...(props.expires ? { expires: props.expires } : {}),
        parameters: props.parameters ?? {},
      },
    ];
  });

  alertsCache.set(zip, alerts);
  return alerts;
};

export const findFreezeWindow = (
  periods: HourlyForecastPeriod[],
  thresholdTempF: number,
  requiredDurationHours: number,
): FreezeWindow | null => {
  let windowStart: Date | null = null;
  let windowEnd: Date | null = null;
  let minTempF = Number.POSITIVE_INFINITY;

  for (const period of periods) {
    if (period.temperatureUnit !== 'F' || period.temperature > thresholdTempF) {
      windowStart = null;
      windowEnd = null;
      minTempF = Number.POSITIVE_INFINITY;
      continue;
    }

    const start = new Date(period.startTime);
    const end = new Date(period.endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      continue;
    }

    windowStart ??= start;
    windowEnd = end;
    minTempF = Math.min(minTempF, period.temperature);

    const durationHours = (windowEnd.getTime() - windowStart.getTime()) / 3_600_000;
    if (durationHours >= requiredDurationHours) {
      return {
        startTime: windowStart,
        endTime: windowEnd,
        minTempF,
        durationHours,
      };
    }
  }

  return null;
};

export const findHailAlert = (alerts: NwsAlert[], minHailSizeIn: number): HailAlertMatch | null => {
  for (const alert of alerts) {
    const haystack = buildHailHaystack(alert);
    if (!/\bhail\b/i.test(haystack)) continue;

    const hailSizeIn = extractHailSizeIn(haystack);
    if (hailSizeIn !== null && hailSizeIn >= minHailSizeIn) {
      return { alert, hailSizeIn };
    }
  }

  return null;
};

const buildHailHaystack = (alert: NwsAlert): string => {
  const parameterText = Object.entries(alert.parameters)
    .flatMap(([key, values]) => [key, ...values])
    .join(' ');
  return [alert.event, alert.headline, alert.description, alert.areaDesc, parameterText].join(' ');
};

const extractHailSizeIn = (text: string): number | null => {
  const explicit = text.match(/(\d+(?:\.\d+)?)\s*(?:inch|inches|in\.|")/i);
  if (explicit?.[1]) return Number(explicit[1]);

  const lower = text.toLowerCase();
  const namedSizes: Array<[RegExp, number]> = [
    [/\bpea(?:-|\s)?size/, 0.25],
    [/\bpenny(?:-|\s)?size/, 0.75],
    [/\bquarter(?:-|\s)?size/, 1],
    [/\bhalf dollar(?:-|\s)?size/, 1.25],
    [/\bping(?:-|\s)?pong(?:-|\s)?size/, 1.5],
    [/\bgolf(?:-|\s)?ball(?:-|\s)?size/, 1.75],
    [/\btennis(?:-|\s)?ball(?:-|\s)?size/, 2.5],
    [/\bbaseball(?:-|\s)?size/, 2.75],
  ];
  return namedSizes.find(([pattern]) => pattern.test(lower))?.[1] ?? null;
};
