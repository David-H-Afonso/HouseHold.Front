export const RouteError = () => {
	return (
		<main className='route-error'>
			<section className='route-error__content'>
				<h1>This page couldn’t open</h1>
				<p>Go back to Home to keep using Household.</p>
				<a href='/dashboard' className='button-primary'>Back to Home</a>
			</section>
		</main>
	)
}
