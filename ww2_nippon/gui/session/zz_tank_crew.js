/**
 * Mirrors Tank Crew vs Combat Engineer repair restrictions in the session HUD cursor / command checks:
 *  - Tank Crew can repair damaged land vehicles (never buildings/foundations/ships).
 *  - Combat Engineers cannot repair Tanks.
 */
{
	const origRepairInfo = g_UnitActions.repair.getActionInfo;
	g_UnitActions.repair.getActionInfo = function(entState, targetState)
	{
		const info = origRepairInfo.apply(this, arguments);
		if (!info || !info.possible)
			return info;

		const builderClasses = entState.identity?.classes || [];
		const targetClasses = targetState.identity?.classes || [];
		const isTankCrew = builderClasses.indexOf("TankCrew") != -1;
		if (isTankCrew)
		{
			if (targetState.foundation ||
				targetClasses.indexOf("Structure") != -1 ||
				targetClasses.indexOf("Ship") != -1 ||
				(targetClasses.indexOf("Vehicle") == -1 &&
				 targetClasses.indexOf("Artillery") == -1 &&
				 targetClasses.indexOf("Siege") == -1))
				return false;
		}
		else if (targetClasses.indexOf("Tank") != -1)
			return false;

		return info;
	};
}
