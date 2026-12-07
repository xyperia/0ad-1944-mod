/**
 * Marks a defensive structure (Wooden Watchtower) whose ranged attack, projectile, range,
 * reload rate, sound, and muzzle VFX dynamically mirror the currently garrisoned soldier.
 */
function OccupiedWeapon() {}

OccupiedWeapon.prototype.Schema = "<empty/>";

OccupiedWeapon.prototype.Init = function()
{
};

OccupiedWeapon.prototype.Serialize = null;

/**
 * Returns the first garrisoned soldier that has a Ranged Attack component, or INVALID_ENTITY.
 */
OccupiedWeapon.prototype.GetOccupant = function()
{
	const cmpGarrisonHolder = Engine.QueryInterface(this.entity, IID_GarrisonHolder);
	if (!cmpGarrisonHolder)
		return INVALID_ENTITY;

	for (const ent of cmpGarrisonHolder.GetEntities())
	{
		const cmpAttack = Engine.QueryInterface(ent, IID_Attack);
		if (cmpAttack && cmpAttack.GetAttackTypes().indexOf("Ranged") != -1)
			return ent;
	}
	return INVALID_ENTITY;
};

Engine.RegisterComponentType(IID_OccupiedWeapon, "OccupiedWeapon", OccupiedWeapon);
