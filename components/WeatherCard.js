// "Weather forecast" card (FR-17): the forecast for the hour of the race start
// (lib/weather.js). When the request fails it shows the last saved forecast
// (lib/forecastCache.js), or a message with Try again.
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { saveForecast, savedForecast } from '../lib/forecastCache';
import { formatDate, formatDateTime } from '../lib/format';
import { colors, spacing, type } from '../lib/theme';
import { fetchForecast } from '../lib/weather';
import Button from './Button';
import Card from './Card';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  RefreshCw,
  Sun,
} from './icons';
import InfoRow from './InfoRow';
import Notice from './Notice';

// Icon keys come from lib/weather.js.
const ICONS = {
  sun: Sun,
  'cloud-sun': CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  storm: CloudLightning,
  snow: CloudSnow,
};

function Forecast({ forecast, startAt }) {
  const Icon = ICONS[forecast.icon] || Cloud;
  return (
    <>
      <View style={styles.top}>
        <View style={styles.iconCircle}>
          <Icon size={28} color={colors.accentStrong} />
        </View>
        <View style={styles.topText}>
          <Text style={styles.temperature}>{forecast.temperature}°C</Text>
          <Text style={styles.condition}>{forecast.label}</Text>
          <Text style={styles.detail}>Chance of rain {forecast.rainChance}%</Text>
        </View>
      </View>
      <InfoRow icon={Droplets} text={forecast.tip} />
      <Text style={styles.detail}>Forecast for {formatDateTime(startAt)}</Text>
    </>
  );
}

// event: { id, latitude, longitude, start_at }. Callers check showsWeather(event).
export default function WeatherCard({ event }) {
  const [result, setResult] = useState(null); // null while loading
  const [saved, setSaved] = useState(null); // last saved forecast, when the request failed
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setResult(null);
      const next = await fetchForecast(event.latitude, event.longitude, event.start_at);
      if (next.status === 'ok') saveForecast(event.id, event.start_at, next);
      const last = next.status === 'error' ? await savedForecast(event.id, event.start_at) : null;
      if (cancelled) return;
      setSaved(last);
      setResult(next);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [event.id, event.latitude, event.longitude, event.start_at, attempt]);

  // The race started while the screen was open.
  if (result && result.status === 'past') return null;

  const retry = (
    <Button title="Try again" icon={RefreshCw} variant="secondary" onPress={() => setAttempt((count) => count + 1)} />
  );

  let body;
  if (!result) {
    body = (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.detail}>Loading the forecast...</Text>
      </View>
    );
  } else if (result.status === 'ok') {
    body = <Forecast forecast={result} startAt={event.start_at} />;
  } else if (result.status === 'too_far') {
    body = (
      <InfoRow
        icon={Cloud}
        text="Forecast not available yet"
        subtext={`Check again from ${formatDate(result.availableFrom)}. Forecasts cover the next 16 days.`}
      />
    );
  } else if (saved) {
    body = (
      <>
        <Forecast forecast={saved.forecast} startAt={event.start_at} />
        <Notice type="warning" message={`Could not update the forecast. Last updated ${formatDateTime(saved.savedAt)}.`}>
          {retry}
        </Notice>
      </>
    );
  } else {
    body = (
      <Notice type="warning" message="The forecast could not be loaded. Check your internet connection.">
        {retry}
      </Notice>
    );
  }

  return <Card title="Weather forecast">{body}</Card>;
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topText: {
    flex: 1,
  },
  temperature: {
    ...type.title,
    color: colors.text,
  },
  condition: {
    ...type.bodyStrong,
    color: colors.text,
  },
  detail: {
    ...type.caption,
    color: colors.textSecondary,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
