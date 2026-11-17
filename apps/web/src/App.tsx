import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Redirect, Route, Router, Switch } from 'wouter';
import { createQueryClient } from './api/queries';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { Shell } from './components/Shell';
import { Splash } from './components/Splash';
import { ErrorState } from './components/states/ErrorState';
import { closeTelegram } from './env/telegram';
import { BASE } from './lib/base';
import { hasModules } from './lib/tenant';
import { ExerciseScreen } from './screens/ExerciseScreen';
import { LandingScreen } from './screens/LandingScreen';
import { ModuleScreen } from './screens/ModuleScreen';
import { ModulesScreen } from './screens/ModulesScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { StatsScreen } from './screens/StatsScreen';
import { TrainScreen } from './screens/TrainScreen';
import { WordsScreen } from './screens/WordsScreen';
import { S } from './strings';

/** Nothing of the app is rendered before the session is known; without one every path is the Landing. */
export function AuthGate() {
  const auth = useAuth();

  if (auth.status === 'loading') return <Splash label={auth.signingIn ? S.landing.signingIn : S.common.loading} />;
  if (auth.status === 'anonymous') return <LandingScreen />;

  if (auth.status === 'fatal') {
    // 'session': the Mini App's initData is too old — only reopening it helps. Anything else can be tried again.
    const expired = auth.fatalReason === 'session';
    return (
      <main className="screen">
        <ErrorState
          message={expired ? S.errors.sessionExpiredTelegram : auth.fatalReason === 'network' ? S.errors.network : S.errors.loadFailed}
          actionLabel={expired ? S.common.close : S.common.retry}
          onAction={expired ? closeTelegram : auth.retry}
        />
      </main>
    );
  }

  return (
    <Shell>
      <Switch>
        <Route path="/" component={TrainScreen} />
        <Route path="/words" component={WordsScreen} />
        <Route path="/stats" component={StatsScreen} />
        <Route path="/settings" component={SettingsScreen} />
        {/* without modules (the English tenant) these paths fall through to the Redirect below: the training screen */}
        {hasModules() && <Route path="/modules" component={ModulesScreen} />}
        {/* the params come as props of the children function: the route's own names, no lookups */}
        {hasModules() && <Route path="/modules/:topic">{(params: { topic: string }) => <ModuleScreen topic={params.topic} />}</Route>}
        {hasModules() && (
          <Route path="/modules/:topic/:exercise">
            {(params: { topic: string; exercise: string }) => <ExerciseScreen topic={params.topic} exercise={params.exercise} />}
          </Route>
        )}
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
    </Shell>
  );
}

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {/* Every route, link and navigate() below is an app path; the router adds the base path. */}
        <Router base={BASE}>
          <AuthGate />
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}
