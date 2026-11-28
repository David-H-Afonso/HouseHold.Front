import type { HouseholdProviderId } from '@/models/api/Integrations'
import { isApiError } from '@/utils/customFetch'
import { ModuleState } from './ModuleState'

export const ProviderModuleState = ({ name, provider, failure }: {
	name: string
	provider: HouseholdProviderId | 'jellyfin'
	failure: unknown
}) => {
	const code = isApiError(failure) ? failure.code : undefined
	const connections = provider === 'jellyfin' ? '/settings/apps' : `/settings/integrations#connection-${provider}`
	switch (code) {
		case 'provider_link_hosted':
			return <ModuleState kind='empty' title={`${name} account is not linked here`} action={{ to: connections, label: 'See authorization options' }}>This app accepts authorization only on the published Household site.</ModuleState>
		case 'provider_reconnect_required':
			return <ModuleState kind='empty' title={`Link your ${name} account`} action={{ to: connections, label: 'Open account settings' }}>Household needs an active authorization to read your data.</ModuleState>
		case 'provider_not_configured':
		case 'jellyfin_not_configured':
			return <ModuleState kind='empty' title={`${name} is not configured`} action={{ to: connections, label: 'Review setup' }}>A Household administrator must configure the server connection.</ModuleState>
		case 'jellyfin_user_not_mapped':
			return <ModuleState kind='empty' title='Choose your Jellyfin profile' action={{ to: connections, label: 'Open user mapping' }}>The service can be reached independently of the profile you use to watch.</ModuleState>
		case 'permission_missing':
			return <ModuleState kind='empty' title={`${name} permission is missing`} action={{ to: connections, label: 'Review permissions' }}>Check what Household is allowed to read from this account.</ModuleState>
		default:
			return <ModuleState kind='error' title={`Could not reach ${name}`} action={{ to: '/apps', label: 'View current service health' }}>Household could not read this source. Try again when the service is available.</ModuleState>
	}
}
