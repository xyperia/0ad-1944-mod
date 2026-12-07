/**
 * Keeps the Formation panel visible alongside the Garrison panel when tanks or occupied transports
 * with formations are selected, so players can always change tank formations after forming up.
 */
{
	const formationPanel = g_SelectionPanels.Formation;
	if (formationPanel)
	{
		formationPanel.conflictsWith = [];

		const origGetItems = formationPanel.getItems;
		formationPanel.getItems = function(unitEntStates)
		{
			const items = origGetItems.apply(this, arguments);
			if (!items.length)
				return items;
			// Leave room if a transport holds 5+ distinct unit types (2+ garrison rows)
			const garrisonRows = g_SelectionPanels.Garrison.used
				? Math.ceil(g_unitPanelButtons.Garrison / (g_SelectionPanels.Garrison.rowLength || 4))
				: 0;
			if (garrisonRows > 1)
				return [];
			return items;
		};

		const origSetupButton = formationPanel.setupButton;
		formationPanel.setupButton = function(data)
		{
			const ok = origSetupButton.apply(this, arguments);
			if (!ok || !g_SelectionPanels.Garrison.used)
				return ok;

			// 1 row of Garrison occupies y=6..44 and healthGarrison uses x=6..13;
			// stack up to 2 rows of 4 formation icons below it above Stance (y=122).
			const cols = data.numberOfItems > 8 ? 5 : 4;
			const hMargin = data.numberOfItems > 8 ? -1 : 1;
			const hOffset = data.numberOfItems > 8 ? 12 : 14;
			setPanelObjectPosition(data.button, data.i, cols, 1, hMargin, 39, hOffset);
			return true;
		};
	}
}
