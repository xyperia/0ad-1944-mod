/**
 * Manages Tank Crew requirements & bonuses on armored tanks:
 *  - Newly spawned owned tanks are pre-garrisoned with InitialCrew (3) Tank Crew units.
 *  - MoveMin (1) required to drive; FireMin (3) required to aim turret and fire.
 *  - FastReloadCrew (4) and FastestReloadCrew (5) shorten RepeatTime.
 */
function TankCrew() {}

TankCrew.prototype.Schema =
	"<element name='InitialCrew'><data type='nonNegativeInteger'/></element>" +
	"<element name='CrewTemplate'><text/></element>" +
	"<element name='MoveMin'><data type='nonNegativeInteger'/></element>" +
	"<element name='FireMin'><data type='nonNegativeInteger'/></element>" +
	"<element name='FastReloadCrew'><data type='positiveInteger'/></element>" +
	"<element name='FastestReloadCrew'><data type='positiveInteger'/></element>" +
	"<element name='FastReloadMultiplier'><ref name='positiveDecimal'/></element>" +
	"<element name='FastestReloadMultiplier'><ref name='positiveDecimal'/></element>";

TankCrew.prototype.Init = function()
{
	this.initialCrewSpawned = false;
};

TankCrew.prototype.GetCrewCount = function()
{
	const cmpGarrisonHolder = Engine.QueryInterface(this.entity, IID_GarrisonHolder);
	return cmpGarrisonHolder ? cmpGarrisonHolder.GetEntities().length : 0;
};

TankCrew.prototype.CanMove = function()
{
	return this.GetCrewCount() >= +this.template.MoveMin;
};

TankCrew.prototype.CanFire = function()
{
	return this.GetCrewCount() >= +this.template.FireMin;
};

TankCrew.prototype.GetReloadMultiplier = function()
{
	const crew = this.GetCrewCount();
	if (crew >= +this.template.FastestReloadCrew)
		return +this.template.FastestReloadMultiplier;
	if (crew >= +this.template.FastReloadCrew)
		return +this.template.FastReloadMultiplier;
	return 1.0;
};

TankCrew.prototype.SpawnInitialCrew = function(owner)
{
	if (this.initialCrewSpawned || owner == INVALID_PLAYER || owner == 0)
		return;
	if (Engine.QueryInterface(this.entity, IID_Foundation))
		return;

	this.initialCrewSpawned = true;
	const cmpGarrisonHolder = Engine.QueryInterface(this.entity, IID_GarrisonHolder);
	if (!cmpGarrisonHolder || cmpGarrisonHolder.GetEntities().length > 0)
		return;

	const count = Math.min(+this.template.InitialCrew, cmpGarrisonHolder.GetCapacity());
	for (let i = 0; i < count; ++i)
	{
		const crew = Engine.AddEntity(this.template.CrewTemplate);
		if (crew == INVALID_ENTITY)
			continue;
		const cmpCrewOwner = Engine.QueryInterface(crew, IID_Ownership);
		const cmpGarrisonable = Engine.QueryInterface(crew, IID_Garrisonable);
		if (cmpCrewOwner)
			cmpCrewOwner.SetOwner(owner);
		if (!cmpGarrisonable || !cmpGarrisonable.Garrison(this.entity))
			Engine.DestroyEntity(crew);
	}
};

TankCrew.prototype.OnOwnershipChanged = function(msg)
{
	if (msg.to != INVALID_PLAYER && msg.to != 0 && !this.initialCrewSpawned)
		this.SpawnInitialCrew(msg.to);
};

TankCrew.prototype.OnGarrisonedUnitsChanged = function()
{
	if (!this.CanMove())
	{
		const cmpUnitMotion = Engine.QueryInterface(this.entity, IID_UnitMotion);
		if (cmpUnitMotion)
			cmpUnitMotion.StopMoving();
		const cmpUnitAI = Engine.QueryInterface(this.entity, IID_UnitAI);
		if (cmpUnitAI && cmpUnitAI.IsWalking && cmpUnitAI.IsWalking())
			cmpUnitAI.StopMoving();
	}
	if (!this.CanFire())
	{
		const cmpAttack = Engine.QueryInterface(this.entity, IID_Attack);
		if (cmpAttack && cmpAttack.target !== undefined)
			cmpAttack.StopAttacking("TargetInvalidated");
		const cmpVehicleTurret = typeof IID_VehicleTurret != "undefined" && Engine.QueryInterface(this.entity, IID_VehicleTurret);
		if (cmpVehicleTurret)
			cmpVehicleTurret.ResetHeading();
	}
};

Engine.RegisterComponentType(IID_TankCrew, "TankCrew", TankCrew);
