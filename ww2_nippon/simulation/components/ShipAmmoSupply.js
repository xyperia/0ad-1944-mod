/**
 * (File named Ship* on purpose: component scripts of all mods load in one alphabetical order, and this one wraps
 * Attack and GuiInterface, which must already be loaded.)
 *
 * Limited ammunition with a paid resupply (the Destroyer's 3-inch anti-tank gun: 50 shells, refilled in 10 s for
 * 100 metal). Both of the Destroyer's gun modes carry this component so the shell count survives switching guns;
 * only the mode with Consumes=true spends shells (its .50 cal BMG mode fires without limit).
 *  - BurstFire.js and StructureMuzzleFlash.js ask HasAmmo() before a shot and Consume() on it.
 *  - Attack.CanAttack is wrapped so an empty gun does not engage at all (no attack cursor, no auto-targeting).
 *  - The "resupply-ammo" command starts a resupply; the gun cannot fire while it runs.
 */
function AmmoSupply() {}

AmmoSupply.prototype.Schema =
	"<a:help>Limited ammunition for the ranged attack, refilled by a paid resupply.</a:help>" +
	"<element name='Max' a:help='Rounds when full'><data type='positiveInteger'/></element>" +
	"<element name='ResupplyTime' a:help='Time in milliseconds a resupply takes'><data type='nonNegativeInteger'/></element>" +
	"<element name='Consumes' a:help='Whether the current weapon spends the rounds'><data type='boolean'/></element>" +
	"<element name='Cost' a:help='Resources spent per resupply'><interleave>" +
		"<element name='food'><data type='nonNegativeInteger'/></element>" +
		"<element name='wood'><data type='nonNegativeInteger'/></element>" +
		"<element name='stone'><data type='nonNegativeInteger'/></element>" +
		"<element name='metal'><data type='nonNegativeInteger'/></element>" +
	"</interleave></element>";

AmmoSupply.prototype.Init = function()
{
	this.ammo = +this.template.Max;
	this.resupplyEnd = 0;
	RegisterAmmoSupplyCommand();
};

AmmoSupply.prototype.OnDeserialized = function()
{
	RegisterAmmoSupplyCommand();
};

AmmoSupply.prototype.GetTime = function()
{
	return Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).GetTime();
};

AmmoSupply.prototype.Consumes = function()
{
	return this.template.Consumes == "true";
};

AmmoSupply.prototype.IsResupplying = function()
{
	return this.resupplyEnd > this.GetTime();
};

/** Whether the current weapon can fire a round now. */
AmmoSupply.prototype.HasAmmo = function()
{
	return !this.Consumes() || (this.ammo > 0 && !this.IsResupplying());
};

AmmoSupply.prototype.Consume = function()
{
	if (!this.Consumes())
		return;
	this.ammo = Math.max(0, this.ammo - 1);
	if (!this.ammo)
		this.Notify(markForTranslation("Destroyer out of anti-tank shells. Resupply to fire the 3-inch gun again."));
};

AmmoSupply.prototype.GetStatus = function()
{
	return {
		"ammo": this.ammo,
		"max": +this.template.Max,
		"consumes": this.Consumes(),
		"resupplyRemaining": Math.max(0, this.resupplyEnd - this.GetTime()),
		"resupplyTime": +this.template.ResupplyTime,
		"cost": this.GetCost()
	};
};

AmmoSupply.prototype.GetCost = function()
{
	const cost = {};
	for (const type in this.template.Cost)
		if (+this.template.Cost[type])
			cost[type] = +this.template.Cost[type];
	return cost;
};

AmmoSupply.prototype.Notify = function(message)
{
	const cmpOwnership = Engine.QueryInterface(this.entity, IID_Ownership);
	if (!cmpOwnership)
		return;
	Engine.QueryInterface(SYSTEM_ENTITY, IID_GuiInterface).PushNotification({
		"type": "text",
		"players": [cmpOwnership.GetOwner()],
		"message": message,
		"translateMessage": true
	});
};

/** @return {boolean} Whether a resupply was started (not when full, already resupplying, or unaffordable). */
AmmoSupply.prototype.StartResupply = function()
{
	if (this.ammo >= +this.template.Max || this.IsResupplying())
		return false;
	const cmpPlayer = QueryOwnerInterface(this.entity, IID_Player);
	if (!cmpPlayer || !cmpPlayer.TrySubtractResources(this.GetCost()))
		return false;
	this.ScheduleRefill(+this.template.ResupplyTime);
	return true;
};

AmmoSupply.prototype.ScheduleRefill = function(delay)
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	this.resupplyEnd = this.GetTime() + delay;
	this.refillTimer = cmpTimer.SetTimeout(this.entity, IID_AmmoSupply, "Refill", delay, null);
};

AmmoSupply.prototype.Refill = function()
{
	delete this.refillTimer;
	this.ammo = +this.template.Max;
	this.resupplyEnd = 0;
	this.Notify(markForTranslation("Destroyer resupplied: anti-tank shells full."));
};

/** Gun switch (template change): the other mode's entity takes over the shells and a running resupply. */
AmmoSupply.prototype.OnEntityRenamed = function(msg)
{
	const cmpNew = Engine.QueryInterface(msg.newentity, IID_AmmoSupply);
	if (!cmpNew)
		return;
	cmpNew.ammo = Math.min(this.ammo, +cmpNew.template.Max);
	const remaining = this.resupplyEnd - this.GetTime();
	if (remaining > 0)
		cmpNew.ScheduleRefill(remaining);
};

Engine.RegisterComponentType(IID_AmmoSupply, "AmmoSupply", AmmoSupply);

/** The "resupply-ammo" command: { "entities": [...] }; every selected entity that can, starts its resupply. */
function RegisterAmmoSupplyCommand()
{
	if (typeof g_Commands == "undefined" || g_Commands["resupply-ammo"])
		return;

	g_Commands["resupply-ammo"] = function(player, cmd, data)
	{
		for (const ent of data.entities || [])
			Engine.QueryInterface(ent, IID_AmmoSupply)?.StartResupply();
	};
}

try
{
	RegisterAmmoSupplyCommand();
}
catch (e)
{
	// g_Commands is not available yet; Init/OnDeserialized register the command.
}

// An empty (or resupplying) gun does not engage: UnitAI, auto-targeting and the attack cursor all ask CanAttack
{
	const canAttack = Attack.prototype.CanAttack;
	Attack.prototype.CanAttack = function(target, wantedTypes)
	{
		const cmpAmmoSupply = Engine.QueryInterface(this.entity, IID_AmmoSupply);
		if (cmpAmmoSupply && !cmpAmmoSupply.HasAmmo())
			return false;
		return canAttack.apply(this, arguments);
	};
}

// The GUI shows the shell count and the resupply countdown
{
	const getEntityState = GuiInterface.prototype.GetEntityState;
	GuiInterface.prototype.GetEntityState = function(player, ent)
	{
		const ret = getEntityState.apply(this, arguments);
		const cmpAmmoSupply = ret && Engine.QueryInterface(ent, IID_AmmoSupply);
		if (cmpAmmoSupply)
			ret.ammoSupply = cmpAmmoSupply.GetStatus();
		return ret;
	};
}
