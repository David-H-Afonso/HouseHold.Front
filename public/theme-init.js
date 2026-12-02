try {
	var theme = localStorage.getItem('household:theme') || ''
	var supported = /^(system|light|dark|gallery|steam|wolverine-(classic|modern)|gta-(vice-city|iv|v|vi)|nintendo|playstation|xbox)$/
	document.documentElement.dataset.theme = supported.test(theme) ? theme : 'system'
} catch (_) {
	document.documentElement.dataset.theme = 'system'
}
