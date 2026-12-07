/**
 * Lets turreted vehicles and warships keep firing while moving.
 * On turreted vehicles, runs a fast tracking tick so the turret rotates continuously toward the active
 * or nearest target in range and fires once aligned and off cooldown.
 */
function ShootWhileMoving() {}

ShootWhileMoving.prototype.Schema =
	"<a:help>Fires the ranged attack at enemies in range while the unit is moving.</a:help>" +
	"<empty/>";

ShootWhileMoving.prototype.TYPE = "Ranged";
ShootWhileMoving.prototype.TRACK_INTERVAL = 150;

ShootWhileMoving.prototype.Init = function()
{
	this.lastShotTime = 0;
};

/** Start the tracking/firing timer once the unit has an owner. */
ShootWhileMoving.prototype.OnOwnershipChanged = function(msg)
{
	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	if (msg.to == INVALID_PLAYER)
	{
		if (this.timer)
			cmpTimer.CancelTimer(this.timer);
		delete this.timer;
		return;
	}
	if (this.timer)
		return;
	const cmpAttack = Engine.QueryInterface(this.entity, IID_Attack);
	if (!cmpAttack || cmpAttack.GetAttackTypes().indexOf(this.TYPE) == -1)
		return;

	const hasTurret = Engine.QueryInterface(this.entity, IID_VehicleTurret) !== null;
	const interval = hasTurret ? this.TRACK_INTERVAL : cmpAttack.GetRepeatTime(this.TYPE);
	this.timer = cmpTimer.SetInterval(this.entity, IID_ShootWhileMoving, "Tick", interval, interval, null);
};

ShootWhileMoving.prototype.Tick = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	const cmpAttack = Engine.QueryInterface(this.entity, IID_Attack);
	const cmpUnitMotion = Engine.QueryInterface(this.entity, IID_UnitMotion);
	if (!cmpPosition || !cmpPosition.IsInWorld() || !cmpAttack || !cmpUnitMotion)
		return;

	const cmpVehicleTurret = Engine.QueryInterface(this.entity, IID_VehicleTurret);
	const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
	if (cmpTankCrew && !cmpTankCrew.CanFire())
	{
		if (cmpVehicleTurret)
			cmpVehicleTurret.ResetHeading();
		return;
	}
	const cmpUnitAI = Engine.QueryInterface(this.entity, IID_UnitAI);
	const isPassive = cmpUnitAI && cmpUnitAI.GetStanceName() == "passive";

	const isValidCombatTarget = (tgt) => {
		if (!tgt || Engine.QueryInterface(tgt, IID_Formation))
			return false;
		if (!Engine.QueryInterface(tgt, IID_Resistance))
			return false;
		return cmpAttack.CanAttack(tgt, [this.TYPE]) && cmpAttack.IsTargetInRange(tgt, this.TYPE);
	};

	// When stationary inside the normal Attack loop, UnitAI/Attack drives firing;
	// only track/return turret heading when idle without a target.
	if (cmpAttack.target !== undefined || !cmpUnitMotion.IsMoveRequested())
	{
		if (cmpVehicleTurret && cmpAttack.target === undefined)
		{
			const orderTarget = cmpUnitAI && cmpUnitAI.order && cmpUnitAI.order.data && cmpUnitAI.order.data.target;
			if (isValidCombatTarget(orderTarget))
				cmpVehicleTurret.AimAt(orderTarget);
			else
				cmpVehicleTurret.ResetHeading();
		}
		return;
	}

	if (isPassive)
	{
		if (cmpVehicleTurret)
			cmpVehicleTurret.ResetHeading();
		return;
	}

	let target = cmpUnitAI && cmpUnitAI.order && cmpUnitAI.order.data && cmpUnitAI.order.data.target;
	if (!isValidCombatTarget(target))
		target = this.FindTarget(cmpAttack);

	if (target === undefined)
	{
		if (cmpVehicleTurret)
			cmpVehicleTurret.ResetHeading();
		return;
	}

	if (cmpVehicleTurret)
	{
		cmpVehicleTurret.AimAt(target);
		if (!cmpVehicleTurret.IsAligned(target))
			return;
	}

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const now = cmpTimer.GetTime();
	const repeat = cmpAttack.GetRepeatTime(this.TYPE);
	if (now - this.lastShotTime < repeat)
		return;

	this.lastShotTime = now;
	cmpAttack.PerformAttack(this.TYPE, target);
};

/** The nearest enemy the gun can hit right now. */
ShootWhileMoving.prototype.FindTarget = function(cmpAttack)
{
	const cmpDiplomacy = QueryOwnerInterface(this.entity, IID_Diplomacy);
	if (!cmpDiplomacy)
		return undefined;
	const enemies = cmpDiplomacy.GetEnemies().filter(p => p != 0);
	if (!enemies.length)
		return undefined;
	const range = cmpAttack.GetRange(this.TYPE);
	const candidates = Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager).ExecuteQuery(
		this.entity, range.min, range.max, enemies, IID_Resistance, true);
	return candidates.find(ent =>
		!Engine.QueryInterface(ent, IID_Formation) &&
		cmpAttack.CanAttack(ent, [this.TYPE]) &&
		cmpAttack.IsTargetInRange(ent, this.TYPE));
};

Engine.RegisterComponentType(IID_ShootWhileMoving, "ShootWhileMoving", ShootWhileMoving);
