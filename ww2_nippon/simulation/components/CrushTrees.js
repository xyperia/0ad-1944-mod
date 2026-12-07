/**
 * Crushes nearby trees (wood.tree) when a tracked tank drives across them, with dust/splinter VFX
 * and wood-crackle sound. Does not grant wood resources.
 *
 * Uses obstruction-edge distances (`accountForSize = true`) so wide/long tank hulls (6x10 m, obstruction
 * size ~3.0 m) crush trees upon front/track contact (~5-6 m center-to-center) before 0 A.D.'s pathfinder
 * halts or steers the tank around the tree's obstruction.
 */
function CrushTrees() {}

CrushTrees.prototype.Schema =
	"<element name='Radius'><ref name='positiveDecimal'/></element>" +
	"<element name='Interval'><data type='positiveInteger'/></element>" +
	"<element name='Sound'><text/></element>" +
	"<element name='Effect'><text/></element>";

CrushTrees.prototype.Init = function()
{
	this.lastX = null;
	this.lastZ = null;
};

CrushTrees.prototype.OnOwnershipChanged = function(msg)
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
	const interval = +this.template.Interval || 100;
	this.timer = cmpTimer.SetInterval(this.entity, IID_CrushTrees, "Tick", interval, interval, null);
};

CrushTrees.prototype.OnDestroy = function()
{
	if (this.timer)
		Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer).CancelTimer(this.timer);
	delete this.timer;
};

CrushTrees.prototype.Tick = function()
{
	const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
	const cmpUnitMotion = Engine.QueryInterface(this.entity, IID_UnitMotion);
	if (!cmpPosition || !cmpPosition.IsInWorld() || !cmpUnitMotion)
		return;

	const pos = cmpPosition.GetPosition2D();
	const moved = this.lastX !== null && (Math.abs(pos.x - this.lastX) > 0.03 || Math.abs(pos.y - this.lastZ) > 0.03);
	this.lastX = pos.x;
	this.lastZ = pos.y;
	if (!moved && !cmpUnitMotion.IsMoveRequested())
		return;

	const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
	if (cmpTankCrew && !cmpTankCrew.CanMove())
		return;

	const cmpRangeManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_RangeManager);
	if (!cmpRangeManager)
		return;

	const edgeReach = +this.template.Radius || 2.0;
	// accountForSize = true measures gap between entity obstruction radii so contact occurs before pathfinding stops the tank
	const gaiaTrees = cmpRangeManager.ExecuteQuery(this.entity, 0, edgeReach, [0], IID_ResourceSupply, true);
	if (!gaiaTrees.length)
		return;

	const cmpObstruction = Engine.QueryInterface(this.entity, IID_Obstruction);
	const selfSize = cmpObstruction ? cmpObstruction.GetSize() : 3.0;
	const rotY = cmpPosition.GetRotation().y;
	const fwdX = Math.sin(rotY);
	const fwdZ = Math.cos(rotY);

	const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
	const cmpSoundManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager);
	let crushedAny = false;
	for (const ent of gaiaTrees)
	{
		const cmpSupply = Engine.QueryInterface(ent, IID_ResourceSupply);
		const type = cmpSupply && cmpSupply.GetType();
		if (!type || type.generic != "wood" || type.specific != "tree")
			continue;

		const cmpTreePos = Engine.QueryInterface(ent, IID_Position);
		if (cmpTreePos && cmpTreePos.IsInWorld())
		{
			const tPos = cmpTreePos.GetPosition();
			const dx = tPos.x - pos.x;
			const dz = tPos.z - pos.y;
			const dist = Math.hypot(dx, dz);
			const cmpTreeObs = Engine.QueryInterface(ent, IID_Obstruction);
			const treeSize = cmpTreeObs ? cmpTreeObs.GetSize() : 1.1;
			const edgeGap = dist - selfSize - treeSize;
			const forwardDot = dist > 1e-4 ? (dx * fwdX + dz * fwdZ) / dist : 1.0;

			// Crush immediately on close hull contact or anywhere ahead of the front/tracks along heading
			if (edgeGap > 1.0 && forwardDot < -0.25)
				continue;

			const fx = Engine.AddEntity(this.template.Effect);
			if (fx != INVALID_ENTITY)
			{
				cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "RemoveEntity", 1100, fx);
				const cmpFxPos = Engine.QueryInterface(fx, IID_Position);
				if (cmpFxPos)
				{
					cmpFxPos.JumpTo(tPos.x, tPos.z);
					cmpFxPos.SetHeightFixed(tPos.y);
					cmpFxPos.MoveOutOfWorld();
					cmpFxPos.MoveTo(tPos.x, tPos.z);
				}
			}
			if (!crushedAny && cmpSoundManager)
				cmpSoundManager.PlaySoundGroupAtPosition(this.template.Sound, tPos);
			crushedAny = true;
		}
		Engine.DestroyEntity(ent);
	}
};

Engine.RegisterComponentType(IID_CrushTrees, "CrushTrees", CrushTrees);
