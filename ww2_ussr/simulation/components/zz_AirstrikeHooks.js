/**
 * Late-loaded hooks of the airstrip air support (Airstrike.js, AirstrikePlane.js):
 *  - the GUI reads the airstrip's mission status (and the headquarters' paradrop status) from the entity state;
 *  - aircraft (class "Aircraft") can only be attacked by entities that carry the class "AntiAir": machine guns on
 *    vehicles and ships, flak and anti-aircraft guns. Everything else (rifles, tank guns, mortars ...) ignores planes.
 * Loads alphabetically after all base simulation components.
 */
{
	const getEntityState = GuiInterface.prototype.GetEntityState;
	GuiInterface.prototype.GetEntityState = function(player, ent)
	{
		const ret = getEntityState.apply(this, arguments);
		const cmpAirstrike = ret && Engine.QueryInterface(ent, IID_Airstrike);
		if (cmpAirstrike)
			ret.airstrike = cmpAirstrike.GetStatus();
		const cmpParadrop = ret && Engine.QueryInterface(ent, IID_Paradrop);
		if (cmpParadrop)
			ret.paradrop = cmpParadrop.GetStatus();
		return ret;
	};

	const getRestrictedClasses = Attack.prototype.GetRestrictedClasses;
	Attack.prototype.GetRestrictedClasses = function(type)
	{
		const restricted = getRestrictedClasses.apply(this, arguments);
		const cmpIdentity = Engine.QueryInterface(this.entity, IID_Identity);
		if (cmpIdentity && cmpIdentity.HasClass("AntiAir"))
			return restricted;
		return restricted.concat(["Aircraft"]);
	};
}
